import { relations } from "drizzle-orm";
import { pgTable, text, timestamp, index, integer, jsonb } from "drizzle-orm/pg-core";

export const user = pgTable("user", {
	id: text().primaryKey(),
	email: text(),
	name: text(),
	image: text(),
	createdAt: timestamp().notNull().defaultNow(),
	updatedAt: timestamp()
		.notNull()
		.defaultNow()
		.$onUpdate(() => new Date()),
});

export const userRelations = relations(user, ({ many }) => ({
	sessions: many(session),
}));

export const session = pgTable(
	"session",
	{
		id: text()
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		userId: text()
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		expiresAt: timestamp().notNull(),
		createdAt: timestamp().notNull().defaultNow(),
	},
	(table) => [index("session_user_id_idx").on(table.userId)],
);

export const sessionRelations = relations(session, ({ one }) => ({
	user: one(user, {
		fields: [session.userId],
		references: [user.id],
	}),
}));

// Conversation table for chat sessions
export const conversation = pgTable(
	"conversation",
	{
		id: text()
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		userId: text()
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		title: text(),
		createdAt: timestamp().notNull().defaultNow(),
		updatedAt: timestamp()
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date()),
	},
	(table) => [index("conversation_user_id_idx").on(table.userId)],
);

export const conversationRelations = relations(conversation, ({ one, many }) => ({
	user: one(user, {
		fields: [conversation.userId],
		references: [user.id],
	}),
	messages: many(message),
	projects: many(project),
}));

// Message table for individual chat messages
export const message = pgTable(
	"message",
	{
		id: text()
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		conversationId: text()
			.notNull()
			.references(() => conversation.id, { onDelete: "cascade" }),
		role: text().notNull(), // "user" | "assistant"
		content: text().notNull(),
		toolCalls: jsonb(), // Tool executions for this message (assistant messages only)
		createdAt: timestamp().notNull().defaultNow(),
	},
	(table) => [index("message_conversation_id_idx").on(table.conversationId)],
);

export const messageRelations = relations(message, ({ one }) => ({
	conversation: one(conversation, {
		fields: [message.conversationId],
		references: [conversation.id],
	}),
}));

// Project table for generated apps
export const project = pgTable(
	"project",
	{
		id: text()
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		userId: text()
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		conversationId: text().references(() => conversation.id),
		name: text().notNull(),
		sandboxId: text(), // Together Code Sandbox / CodeSandbox SDK reference
		status: text().notNull().default("creating"), // creating | ready | building | deployed
		previewUrl: text(), // URL to preview the app
		createdAt: timestamp().notNull().defaultNow(),
		updatedAt: timestamp()
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date()),
	},
	(table) => [
		index("project_user_id_idx").on(table.userId),
		index("project_conversation_id_idx").on(table.conversationId),
	],
);

export const projectRelations = relations(project, ({ one, many }) => ({
	user: one(user, {
		fields: [project.userId],
		references: [user.id],
	}),
	conversation: one(conversation, {
		fields: [project.conversationId],
		references: [conversation.id],
	}),
	agentSessions: many(agentSession),
}));

// Update user relations to include new tables
export const userConversationsRelation = relations(user, ({ many }) => ({
	conversations: many(conversation),
	projects: many(project),
	agentSessions: many(agentSession),
}));

// Agent session for tracking Claude Code execution
export const agentSession = pgTable(
	"agent_session",
	{
		id: text()
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		projectId: text()
			.notNull()
			.references(() => project.id, { onDelete: "cascade" }),
		userId: text()
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		status: text().notNull().default("pending"), // pending | running | completed | failed | cancelled
		prompt: text().notNull(),
		claudeSessionId: text(), // Claude Code's internal session ID for --continue
		startedAt: timestamp(),
		completedAt: timestamp(),
		error: text(),
		createdAt: timestamp().notNull().defaultNow(),
		updatedAt: timestamp()
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date()),
	},
	(table) => [
		index("agent_session_project_id_idx").on(table.projectId),
		index("agent_session_user_id_idx").on(table.userId),
		index("agent_session_status_idx").on(table.status),
	],
);

export const agentSessionRelations = relations(agentSession, ({ one, many }) => ({
	project: one(project, {
		fields: [agentSession.projectId],
		references: [project.id],
	}),
	user: one(user, {
		fields: [agentSession.userId],
		references: [user.id],
	}),
	events: many(agentEvent),
}));

// Agent events for streaming and reconnection
export const agentEvent = pgTable(
	"agent_event",
	{
		id: text()
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		sessionId: text()
			.notNull()
			.references(() => agentSession.id, { onDelete: "cascade" }),
		sequence: integer().notNull(), // Order of events
		eventType: text().notNull(), // tool_start | tool_end | text | error | done
		eventData: jsonb().notNull(), // Structured event payload
		createdAt: timestamp().notNull().defaultNow(),
	},
	(table) => [
		index("agent_event_session_id_idx").on(table.sessionId),
		index("agent_event_session_sequence_idx").on(table.sessionId, table.sequence),
	],
);

export const agentEventRelations = relations(agentEvent, ({ one }) => ({
	session: one(agentSession, {
		fields: [agentEvent.sessionId],
		references: [agentSession.id],
	}),
}));
