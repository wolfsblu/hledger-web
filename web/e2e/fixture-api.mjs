/**
 * Deterministic fixture API for the Playwright suite.
 *
 * This is test infrastructure only: it lives under `e2e/`, is never imported by
 * the app, and deliberately mimics the shapes in `packages/contracts`.
 */
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

const PORT = Number(process.env.FIXTURE_API_PORT ?? 8099);
const PAGE_DEFAULT = 50;
const CURRENCY = '$';

const MERCHANTS = [
	{
		description: 'Coffee House',
		payee: 'Coffee House',
		account: 'expenses:food:coffee',
		amount: '4.75'
	},
	{
		description: 'Amazon Marketplace',
		payee: 'Amazon',
		account: 'expenses:shopping',
		amount: '29.99'
	},
	{ description: 'Starbucks', payee: 'Starbucks', account: 'expenses:food:coffee', amount: '6.20' },
	{
		description: 'Whole Foods',
		payee: 'Whole Foods',
		account: 'expenses:food:groceries',
		amount: '84.10'
	},
	{ description: 'Monthly salary', payee: 'Acme', account: 'income:salary', amount: '-2500.00' },
	{
		description: 'Electric utility',
		payee: 'City Power',
		account: 'expenses:utilities:electric',
		amount: '71.34'
	},
	{ description: 'Train pass', payee: 'Transit', account: 'expenses:transport', amount: '49.00' },
	{ description: 'Book shop', payee: 'Page Turner', account: 'expenses:books', amount: '18.50' }
];

let generation = 1;
let transactions = [];
let savedViews = [];
const clients = new Set();

function initialTransactions(count = 240) {
	const rows = [];
	for (let index = 1; index <= count; index += 1) {
		const merchant = MERCHANTS[(index - 1) % MERCHANTS.length];
		const day = new Date(Date.UTC(2026, 9, 1 + Math.floor((index - 1) / 3)));
		const date = day.toISOString().slice(0, 10);
		const status = index % 9 === 0 ? 'unmarked' : index % 5 === 0 ? 'pending' : 'cleared';
		const amount = merchant.amount;
		const id = `txn-${String(index).padStart(4, '0')}`;
		rows.push({
			id,
			date,
			date2: null,
			status,
			code: index % 11 === 0 ? `CARD-${index}` : null,
			description: `${merchant.description} #${index}`,
			comment: index % 13 === 0 ? 'Reviewed in the fixture journal' : null,
			payee: merchant.payee,
			postings: [
				{
					index: 0,
					account: merchant.account,
					amount,
					commodity: CURRENCY,
					direction: amount.startsWith('-') ? 'credit' : 'debit',
					status,
					comment: index % 17 === 0 ? 'posting note' : null,
					tags: index % 7 === 0 ? [{ name: 'reviewed', value: 'yes' }] : []
				},
				{
					index: 1,
					account: 'assets:checking',
					amount: negate(amount),
					commodity: CURRENCY,
					direction: amount.startsWith('-') ? 'debit' : 'credit',
					status,
					comment: null,
					tags: []
				}
			],
			source: { file: 'e2e/fixture.journal', start: index * 5, end: index * 5 + 4 },
			importBatchId: index % 8 === 0 ? '00000000-0000-4000-8000-000000000123' : null,
			tags: index % 7 === 0 ? [{ name: 'reviewed', value: 'yes' }] : [],
			previousId: null
		});
	}
	return rows.sort((a, b) =>
		a.date === b.date ? a.id.localeCompare(b.id) : b.date.localeCompare(a.date)
	);
}

function reset() {
	generation = 1;
	transactions = initialTransactions();
	savedViews = [];
	broadcast({ type: 'journal:status', status: journalStatus() });
}

function negate(amount) {
	return amount.startsWith('-') ? amount.slice(1) : `-${amount}`;
}

function absAmount(transaction) {
	let max = 0;
	for (const posting of transaction.postings) {
		max = Math.max(max, Math.abs(Number(posting.amount)));
	}
	return max;
}

function amountValue(transaction) {
	const posting = transaction.postings[0];
	return Number(posting.amount);
}

function journalStatus() {
	return {
		journalPath: '/e2e/fixture.journal',
		state: 'ok',
		generation,
		hash: `fixture-${generation}`,
		lastSyncAt: '2026-11-29T10:00:00.000Z',
		lastSuccessAt: '2026-11-29T10:00:00.000Z',
		lastError: null,
		counts: {
			transactions: transactions.length,
			postings: transactions.reduce((sum, transaction) => sum + transaction.postings.length, 0),
			accounts: uniqueAccounts().length,
			files: 1
		},
		sync: {
			running: false,
			queued: false,
			lastDurationMs: 42,
			lastReason: 'fixture',
			lastSkipped: null
		},
		hledgerVersion: '1.52.4-e2e'
	};
}

function uniqueAccounts() {
	const set = new Set();
	for (const transaction of transactions) {
		for (const posting of transaction.postings) set.add(posting.account);
	}
	return [...set].sort();
}

function matchesFreeText(transaction, term) {
	const needle = term.toLowerCase();
	const haystack = [
		transaction.description,
		transaction.payee,
		transaction.comment ?? '',
		...transaction.postings.map((posting) => posting.account),
		...transaction.tags.map((tag) => `${tag.name}:${tag.value}`)
	]
		.join(' ')
		.toLowerCase();
	return haystack.includes(needle);
}

function parseQuery(url) {
	const q = url.searchParams.get('q')?.trim() ?? '';
	const status = url.searchParams.get('status') ?? '';
	const account = url.searchParams.get('account') ?? '';
	const from = url.searchParams.get('from') ?? '';
	const to = url.searchParams.get('to') ?? '';
	const commodity = url.searchParams.get('commodity') ?? '';
	const minAmount = url.searchParams.get('minAmount');
	const maxAmount = url.searchParams.get('maxAmount');
	const sort = url.searchParams.get('sort') ?? '';
	const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit') ?? PAGE_DEFAULT)));
	const cursor = url.searchParams.get('cursor') ?? '';
	const offset = cursor ? Number(Buffer.from(cursor, 'base64url').toString('utf8')) || 0 : 0;

	return { q, status, account, from, to, commodity, minAmount, maxAmount, sort, limit, offset };
}

function filterTransactions(query) {
	let rows = transactions.filter((transaction) => {
		if (query.q && !matchesFreeText(transaction, query.q)) return false;
		if (query.status && transaction.status !== query.status) return false;
		if (query.from && transaction.date < query.from) return false;
		if (query.to && transaction.date > query.to) return false;
		if (query.account) {
			const matches = transaction.postings.some(
				(posting) =>
					posting.account === query.account || posting.account.startsWith(`${query.account}:`)
			);
			if (!matches) return false;
		}
		if (query.commodity) {
			if (!transaction.postings.some((posting) => posting.commodity === query.commodity))
				return false;
		}
		if (query.minAmount !== null && query.minAmount !== '') {
			if (!(amountValue(transaction) >= Number(query.minAmount))) return false;
		}
		if (query.maxAmount !== null && query.maxAmount !== '') {
			if (!(amountValue(transaction) <= Number(query.maxAmount))) return false;
		}
		return true;
	});

	const explicitSort = query.sort;
	const sort = explicitSort || (query.q ? 'relevance' : 'date_desc');
	rows = [...rows].sort((a, b) => {
		if (sort === 'date_asc')
			return a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date);
		if (sort === 'amount_desc') return absAmount(b) - absAmount(a) || a.id.localeCompare(b.id);
		if (sort === 'amount_asc') return absAmount(a) - absAmount(b) || a.id.localeCompare(b.id);
		if (sort === 'description_asc') return a.description.localeCompare(b.description);
		if (sort === 'description_desc') return b.description.localeCompare(a.description);
		if (sort === 'relevance') {
			const score = (transaction) => (matchesFreeText(transaction, query.q) ? 1 : 0);
			return score(b) - score(a) || b.date.localeCompare(a.date) || a.id.localeCompare(b.id);
		}
		return a.date === b.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date);
	});
	return { rows, sort };
}

function highlight(transaction, q) {
	if (!q) return null;
	const index = transaction.description.toLowerCase().indexOf(q.toLowerCase());
	if (index < 0) return null;
	return {
		field: 'description',
		text: transaction.description,
		segments: [
			...(index > 0 ? [{ text: transaction.description.slice(0, index), match: false }] : []),
			{ text: transaction.description.slice(index, index + q.length), match: true },
			...(index + q.length < transaction.description.length
				? [{ text: transaction.description.slice(index + q.length), match: false }]
				: [])
		]
	};
}

function pageResponse(query) {
	const { rows, sort } = filterTransactions(query);
	const page = rows.slice(query.offset, query.offset + query.limit);
	const nextOffset = query.offset + page.length;
	const items = page.map((transaction) => {
		const item = { ...transaction };
		if (query.q) {
			item.relevance = 0.5;
			const h = highlight(transaction, query.q);
			if (h) item.highlight = h;
		}
		return item;
	});
	return {
		items,
		nextCursor:
			nextOffset < rows.length
				? Buffer.from(String(nextOffset), 'utf8').toString('base64url')
				: null,
		total: rows.length,
		generation,
		sort
	};
}

function facets(query) {
	const { rows } = filterTransactions(query);
	const accounts = new Map();
	const payees = new Map();
	const tags = new Map();
	const statuses = new Map();
	const commodities = new Map();
	let min = null;
	let max = null;
	for (const transaction of rows) {
		payees.set(transaction.payee, (payees.get(transaction.payee) ?? 0) + 1);
		statuses.set(transaction.status, (statuses.get(transaction.status) ?? 0) + 1);
		min = min === null || transaction.date < min ? transaction.date : min;
		max = max === null || transaction.date > max ? transaction.date : max;
		for (const tag of transaction.tags) {
			const key = `${tag.name}\u0000${tag.value}`;
			const current = tags.get(key) ?? { name: tag.name, value: tag.value || null, count: 0 };
			current.count += 1;
			tags.set(key, current);
		}
		for (const posting of transaction.postings) {
			accounts.set(posting.account, (accounts.get(posting.account) ?? 0) + 1);
			commodities.set(posting.commodity, (commodities.get(posting.commodity) ?? 0) + 1);
			for (const tag of posting.tags) {
				const key = `${tag.name}\u0000${tag.value}`;
				const current = tags.get(key) ?? { name: tag.name, value: tag.value || null, count: 0 };
				current.count += 1;
				tags.set(key, current);
			}
		}
	}
	const convert = (map) =>
		[...map.entries()]
			.map(([value, count]) => ({ value, count }))
			.sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
	return {
		total: rows.length,
		generation,
		accounts: convert(accounts),
		payees: convert(payees),
		tags: [...tags.values()].sort((a, b) => b.count - a.count),
		statuses: convert(statuses),
		commodities: convert(commodities),
		dateRange: { min, max }
	};
}

function accountType(name) {
	const root = name.split(':')[0];
	return (
		{
			assets: 'Asset',
			liabilities: 'Liability',
			equity: 'Equity',
			income: 'Revenue',
			expenses: 'Expense',
			cash: 'Cash'
		}[root] ?? null
	);
}

function accountTree() {
	const names = uniqueAccounts();
	const nodes = new Map();
	const ensure = (name) => {
		if (nodes.has(name)) return nodes.get(name);
		const segments = name.split(':');
		const node = {
			name,
			parent: segments.length > 1 ? segments.slice(0, -1).join(':') : null,
			depth: segments.length,
			type: accountType(name),
			declared: segments.length === 1,
			firstSeen: '2026-10-01',
			lastSeen: '2026-11-29',
			children: []
		};
		nodes.set(name, node);
		if (node.parent) ensure(node.parent).children.push(node);
		return node;
	};
	for (const name of names) ensure(name);
	return {
		items: [...nodes.values()]
			.filter((node) => node.parent === null)
			.sort((a, b) => a.name.localeCompare(b.name))
	};
}

function meta() {
	const payees = new Set();
	const tags = new Set();
	const commodities = new Set();
	for (const transaction of transactions) {
		payees.add(transaction.payee);
		for (const tag of transaction.tags) tags.add(tag.name);
		for (const posting of transaction.postings) {
			commodities.add(posting.commodity);
			for (const tag of posting.tags) tags.add(tag.name);
		}
	}
	return {
		payees: [...payees].sort(),
		tags: [...tags].sort(),
		commodities: [...commodities].sort(),
		hledgerVersion: '1.52.4-e2e'
	};
}

function json(response, status, body) {
	const payload = JSON.stringify(body);
	response.writeHead(status, {
		'content-type': 'application/json; charset=utf-8',
		'cache-control': 'no-store',
		'content-length': Buffer.byteLength(payload)
	});
	response.end(payload);
}

function readBody(request) {
	return new Promise((resolve) => {
		let body = '';
		request.on('data', (chunk) => {
			body += chunk;
		});
		request.on('end', () => {
			try {
				resolve(body ? JSON.parse(body) : {});
			} catch {
				resolve({});
			}
		});
	});
}

function broadcast(event) {
	const data = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
	for (const response of clients) {
		if (!response.writableEnded) response.write(data);
	}
}

function bump() {
	generation += 1;
	transactions.unshift({
		id: `sync-${generation}`,
		date: '2026-11-30',
		date2: null,
		status: 'cleared',
		code: null,
		description: `Coffee sync update ${generation}`,
		comment: 'Added by the SSE test control endpoint',
		payee: 'Coffee House',
		postings: [
			{
				index: 0,
				account: 'expenses:food:coffee',
				amount: '3.50',
				commodity: CURRENCY,
				direction: 'debit',
				status: 'cleared',
				comment: null,
				tags: []
			},
			{
				index: 1,
				account: 'assets:checking',
				amount: '-3.50',
				commodity: CURRENCY,
				direction: 'credit',
				status: 'cleared',
				comment: null,
				tags: []
			}
		],
		source: { file: 'e2e/fixture.journal', start: 1, end: 5 },
		importBatchId: null,
		tags: [],
		previousId: null
	});
	broadcast({ type: 'journal:updated', generation, at: new Date().toISOString() });
	broadcast({ type: 'journal:status', status: journalStatus() });
	return generation;
}

function saveView(body) {
	const name = typeof body.name === 'string' ? body.name.trim() : '';
	if (!name || name.length > 120) return null;
	const query = body.query && typeof body.query === 'object' ? body.query : {};
	const sort = body.sort ?? query.sort ?? 'date_desc';
	const now = new Date().toISOString();
	return {
		id: randomUUID(),
		name,
		query: { limit: 50, ...query, sort },
		sort,
		createdAt: now,
		updatedAt: now
	};
}

const server = createServer(async (request, response) => {
	const url = new URL(request.url ?? '/', `http://127.0.0.1:${PORT}`);
	const path = url.pathname;

	if (request.method === 'GET' && path === '/__test/health') {
		response.writeHead(200, { 'content-type': 'text/plain' });
		response.end('ok');
		return;
	}
	if (request.method === 'POST' && path === '/__test/reset') {
		reset();
		json(response, 200, { generation, transactions: transactions.length });
		return;
	}
	if (request.method === 'POST' && path === '/__test/bump') {
		json(response, 200, { generation: bump() });
		return;
	}
	if (request.method === 'POST' && path === '/__test/seed') {
		const count = Math.max(1, Math.min(20000, Number(url.searchParams.get('count') ?? 240)));
		generation += 1;
		transactions = initialTransactions(count);
		broadcast({ type: 'journal:status', status: journalStatus() });
		json(response, 200, { generation, transactions: transactions.length });
		return;
	}

	if (request.method === 'GET' && path === '/api/v1/journal/status') {
		json(response, 200, journalStatus());
		return;
	}
	if (request.method === 'GET' && path === '/api/v1/transactions') {
		json(response, 200, pageResponse(parseQuery(url)));
		return;
	}
	if (request.method === 'GET' && path.startsWith('/api/v1/transactions/')) {
		const id = decodeURIComponent(path.slice('/api/v1/transactions/'.length));
		const transaction = transactions.find((candidate) => candidate.id === id);
		if (!transaction) {
			json(response, 404, { error: 'not_found', message: `No transaction with id ${id}` });
		} else {
			json(response, 200, transaction);
		}
		return;
	}
	if (request.method === 'GET' && path === '/api/v1/search/facets') {
		json(response, 200, facets(parseQuery(url)));
		return;
	}
	if (request.method === 'GET' && path === '/api/v1/accounts/tree') {
		json(response, 200, accountTree());
		return;
	}
	if (request.method === 'GET' && path === '/api/v1/meta') {
		json(response, 200, meta());
		return;
	}

	if (request.method === 'GET' && path === '/api/v1/saved-views') {
		json(response, 200, { items: savedViews });
		return;
	}
	if (request.method === 'POST' && path === '/api/v1/saved-views') {
		const body = await readBody(request);
		const view = saveView(body);
		if (!view) {
			json(response, 400, { error: 'invalid_body', message: 'Invalid saved view' });
			return;
		}
		savedViews.push(view);
		json(response, 201, view);
		return;
	}
	if (path.startsWith('/api/v1/saved-views/')) {
		const id = decodeURIComponent(path.slice('/api/v1/saved-views/'.length));
		const index = savedViews.findIndex((view) => view.id === id);
		if (request.method === 'GET') {
			if (index < 0) json(response, 404, { error: 'not_found', message: 'No saved view' });
			else json(response, 200, savedViews[index]);
			return;
		}
		if (request.method === 'PATCH') {
			if (index < 0) {
				json(response, 404, { error: 'not_found', message: 'No saved view' });
				return;
			}
			const body = await readBody(request);
			const existing = savedViews[index];
			const updated = {
				...existing,
				name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name,
				query: body.query
					? { ...body.query, limit: 50, sort: body.sort ?? existing.sort }
					: existing.query,
				sort: body.sort ?? existing.sort,
				updatedAt: new Date().toISOString()
			};
			savedViews[index] = updated;
			json(response, 200, updated);
			return;
		}
		if (request.method === 'DELETE') {
			if (index < 0) {
				json(response, 404, { error: 'not_found', message: 'No saved view' });
				return;
			}
			savedViews.splice(index, 1);
			response.writeHead(204);
			response.end();
			return;
		}
	}

	if (request.method === 'GET' && path === '/api/v1/events') {
		response.writeHead(200, {
			'content-type': 'text/event-stream; charset=utf-8',
			'cache-control': 'no-cache, no-transform',
			connection: 'keep-alive',
			'x-accel-buffering': 'no'
		});
		response.write('retry: 500\n\n');
		response.write(
			`event: journal:status\ndata: ${JSON.stringify({ type: 'journal:status', status: journalStatus() })}\n\n`
		);
		clients.add(response);
		const heartbeat = setInterval(() => {
			if (!response.writableEnded) response.write(': ping\n\n');
		}, 15000);
		heartbeat.unref();
		request.on('close', () => {
			clearInterval(heartbeat);
			clients.delete(response);
		});
		return;
	}

	json(response, 404, {
		error: 'not_found',
		message: `No fixture route for ${request.method} ${path}`
	});
});

reset();
server.listen(PORT, '127.0.0.1', () => {
	console.log(`fixture API listening on http://127.0.0.1:${PORT}`);
});
