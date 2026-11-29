import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePrintCsv, CsvParseError } from './csv.js';

function fixture(name: string): string {
	return readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
}

describe('parsePrintCsv', () => {
	it('parses quoted commas, Unicode, comments, and CRLF/BOM', () => {
		const csv = `\uFEFF${fixture('quoted-unicode.csv').replace(/\n/g, '\r\n')}`;
		const transactions = parsePrintCsv(csv);
		expect(transactions).toHaveLength(1);
		const transaction = transactions[0]!;
		expect(transaction).toMatchObject({
			txnIndex: 1,
			date: '2026-01-01',
			date2: null,
			status: '*',
			code: null,
			description: 'Café, "Quoted"',
			comment: 'txn comment',
			payee: 'Café, "Quoted"'
		});
		expect(transaction.postings).toHaveLength(2);
		expect(transaction.postings[0]).toMatchObject({
			index: 0,
			account: 'expenses:food',
			quantity: '10.00',
			commodity: '$',
			credit: null,
			debit: '10.00',
			comment: 'posting comment'
		});
		expect(transaction.postings[1]).toMatchObject({
			index: 1,
			account: 'assets:cash',
			quantity: '-10.00',
			credit: '10.00',
			debit: null
		});
	});

	it('parses multi-commodity transactions and decimal commas exactly', () => {
		const transactions = parsePrintCsv(fixture('multi-commodity.csv'));
		expect(transactions).toHaveLength(2);
		expect(transactions[0]!.postings.map((posting) => posting.commodity)).toEqual([
			'AAPL',
			'$'
		]);
		expect(transactions[1]!.postings[0]).toMatchObject({
			quantity: '1234.56',
			commodity: 'EUR',
			debit: '1234.56'
		});
		expect(transactions[1]!.postings[1]).toMatchObject({
			quantity: '-1234.56',
			credit: '1234.56'
		});
	});

	it('keeps negative, zero, date2, status, and code values', () => {
		const transactions = parsePrintCsv(fixture('amounts.csv'));
		expect(transactions[0]!.postings[0]).toMatchObject({
			quantity: '-12.30',
			credit: '12.30',
			debit: null
		});
		expect(transactions[0]!.status).toBe('!');
		expect(transactions[1]!.date2).toBe('2026-01-08');
		expect(transactions[1]!.code).toBe('INV-1');
		expect(transactions[1]!.postings[0]!.quantity).toBe('0.00');
		expect(transactions[1]!.postings[1]!.quantity).toBe('0.00');
	});

	it('parses split transactions', () => {
		const transactions = parsePrintCsv(fixture('split.csv'));
		expect(transactions).toHaveLength(1);
		expect(transactions[0]!.postings).toHaveLength(3);
		expect(transactions[0]!.postings.map((posting) => posting.account)).toEqual([
			'expenses:food',
			'expenses:rent',
			'assets:cash'
		]);
	});

	it('keeps duplicate transactions as separate txn indexes', () => {
		const transactions = parsePrintCsv(fixture('duplicates.csv'));
		expect(transactions).toHaveLength(2);
		expect(transactions[0]!.txnIndex).toBe(1);
		expect(transactions[1]!.txnIndex).toBe(2);
		expect(transactions[0]!.description).toBe(transactions[1]!.description);
		expect(transactions[0]!.postings).toEqual(transactions[1]!.postings);
	});

	it('rejects inconsistent transaction fields within one txnidx', () => {
		const csv = [
			'"txnidx","date","date2","status","code","description","comment","account","amount","commodity","credit","debit","posting-status","posting-comment"',
			'"1","2026-01-01","","","","One","","expenses:food","1.00","$","","1.00","",""',
			'"1","2026-01-01","","","","Two","","assets:cash","-1.00","$","1.00","","",""'
		].join('\n');
		expect(() => parsePrintCsv(csv)).toThrow(CsvParseError);
	});

	it('rejects malformed amounts', () => {
		const csv = [
			'"txnidx","date","date2","status","code","description","comment","account","amount","commodity","credit","debit","posting-status","posting-comment"',
			'"1","2026-01-01","","","","Bad","","expenses:food","$1.00","$","","1.00","",""'
		].join('\n');
		expect(() => parsePrintCsv(csv)).toThrow(CsvParseError);
	});
});
