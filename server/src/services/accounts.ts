import type { Account as AccountDto, AccountTreeNode, AccountType } from '@hledger-web/contracts';

interface MutableNode {
	name: string;
	parent: string | null;
	depth: number;
	type: AccountType | null;
	declared: boolean;
	firstSeen: string | null;
	lastSeen: string | null;
	children: MutableNode[];
}

/**
 * hledger lists accounts with postings, not every implicit parent. The tree
 * therefore synthesises missing parent nodes so the UI can render a stable
 * hierarchy. Synthetic nodes inherit a type only when all children agree.
 */
export function buildAccountTree(accounts: AccountDto[]): AccountTreeNode[] {
	const nodes = new Map<string, MutableNode>();

	for (const account of accounts) {
		nodes.set(account.name, {
			name: account.name,
			parent: account.parent,
			depth: account.depth,
			type: account.type,
			declared: account.declared,
			firstSeen: account.firstSeen,
			lastSeen: account.lastSeen,
			children: []
		});
	}

	for (const account of accounts) {
		let parent = account.parent;
		while (parent !== null) {
			if (!nodes.has(parent)) {
				nodes.set(parent, {
					name: parent,
					parent: parentName(parent),
					depth: parent.split(':').length,
					type: null,
					declared: false,
					firstSeen: null,
					lastSeen: null,
					children: []
				});
			}
			parent = parentName(parent);
		}
	}

	const roots: MutableNode[] = [];
	for (const node of nodes.values()) {
		if (node.parent !== null && nodes.has(node.parent)) {
			nodes.get(node.parent)?.children.push(node);
		} else {
			roots.push(node);
		}
	}

	for (const root of roots) finalise(root);
	roots.sort((a, b) => compareStrings(a.name, b.name));
	return roots.map(toDto);
}

function finalise(node: MutableNode): void {
	node.children.sort((a, b) => compareStrings(a.name, b.name));
	for (const child of node.children) finalise(child);

	const childTypes = new Set(
		node.children.map((child) => child.type).filter((type): type is AccountType => type !== null)
	);
	if (node.type === null && childTypes.size === 1) {
		node.type = [...childTypes][0] ?? null;
	}

	for (const child of node.children) {
		if (child.firstSeen && (!node.firstSeen || child.firstSeen < node.firstSeen)) {
			node.firstSeen = child.firstSeen;
		}
		if (child.lastSeen && (!node.lastSeen || child.lastSeen > node.lastSeen)) {
			node.lastSeen = child.lastSeen;
		}
		if (child.declared) node.declared = true;
	}
}

function toDto(node: MutableNode): AccountTreeNode {
	return {
		name: node.name,
		parent: node.parent,
		depth: node.depth,
		type: node.type,
		declared: node.declared,
		firstSeen: node.firstSeen,
		lastSeen: node.lastSeen,
		children: node.children.map(toDto)
	};
}

function parentName(name: string): string | null {
	const separator = name.lastIndexOf(':');
	return separator === -1 ? null : name.slice(0, separator);
}

function compareStrings(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}
