"use client";

import { useState, useMemo } from "react";

interface FileItem {
	path: string;
	content: string;
}

interface TreeNode {
	name: string;
	path: string;
	isDirectory: boolean;
	children: TreeNode[];
	content?: string;
}

interface FileTreeProps {
	files: FileItem[];
	onFileSelect: (file: FileItem) => void;
	selectedPath?: string;
}

function buildTree(files: FileItem[]): TreeNode[] {
	const root: TreeNode[] = [];

	for (const file of files) {
		const parts = file.path.split("/");
		let currentLevel = root;

		for (let i = 0; i < parts.length; i++) {
			const part = parts[i];
			const isLast = i === parts.length - 1;
			const currentPath = parts.slice(0, i + 1).join("/");

			let existing = currentLevel.find((n) => n.name === part);

			if (!existing) {
				existing = {
					name: part,
					path: currentPath,
					isDirectory: !isLast,
					children: [],
					content: isLast ? file.content : undefined,
				};
				currentLevel.push(existing);
			}

			if (!isLast) {
				currentLevel = existing.children;
			}
		}
	}

	// Sort: directories first, then alphabetically
	function sortTree(nodes: TreeNode[]): TreeNode[] {
		return nodes
			.sort((a, b) => {
				if (a.isDirectory && !b.isDirectory) return -1;
				if (!a.isDirectory && b.isDirectory) return 1;
				return a.name.localeCompare(b.name);
			})
			.map((node) => ({
				...node,
				children: sortTree(node.children),
			}));
	}

	return sortTree(root);
}

function TreeNodeItem({
	node,
	onFileSelect,
	selectedPath,
	depth = 0,
}: {
	node: TreeNode;
	onFileSelect: (file: FileItem) => void;
	selectedPath?: string;
	depth?: number;
}) {
	const [isExpanded, setIsExpanded] = useState(depth < 2);

	const handleClick = () => {
		if (node.isDirectory) {
			setIsExpanded(!isExpanded);
		} else {
			onFileSelect({ path: node.path, content: node.content || "" });
		}
	};

	const isSelected = selectedPath === node.path;

	return (
		<div>
			<button
				onClick={handleClick}
				className={`w-full text-left px-2 py-1 text-sm hover:bg-gray-100 flex items-center gap-1 ${
					isSelected ? "bg-blue-100 text-blue-900" : ""
				}`}
				style={{ paddingLeft: `${depth * 12 + 8}px` }}
			>
				{node.isDirectory ? (
					<span className="text-gray-500">{isExpanded ? "▼" : "▶"}</span>
				) : (
					<span className="text-gray-400 w-3" />
				)}
				<span className={node.isDirectory ? "font-medium" : ""}>
					{node.name}
				</span>
			</button>
			{node.isDirectory && isExpanded && (
				<div>
					{node.children.map((child) => (
						<TreeNodeItem
							key={child.path}
							node={child}
							onFileSelect={onFileSelect}
							selectedPath={selectedPath}
							depth={depth + 1}
						/>
					))}
				</div>
			)}
		</div>
	);
}

export function FileTree({ files, onFileSelect, selectedPath }: FileTreeProps) {
	const tree = useMemo(() => buildTree(files), [files]);

	if (files.length === 0) {
		return (
			<div className="p-4 text-sm text-gray-500 text-center">
				No files generated yet
			</div>
		);
	}

	return (
		<div className="py-2 overflow-y-auto">
			{tree.map((node) => (
				<TreeNodeItem
					key={node.path}
					node={node}
					onFileSelect={onFileSelect}
					selectedPath={selectedPath}
				/>
			))}
		</div>
	);
}
