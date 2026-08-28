import {
  feedbackSubmissions,
  type FeedbackSubmission,
  type InsertFeedback,
  type User,
  type InsertUser,
} from "@shared/schema";
import { desc } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { randomUUID } from "crypto";

// modify the interface with any CRUD methods
// you might need

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  createFeedback(feedback: InsertFeedback): Promise<FeedbackSubmission>;
  listFeedback(): Promise<FeedbackSubmission[]>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private feedback: Map<string, FeedbackSubmission>;

  constructor() {
    this.users = new Map();
    this.feedback = new Map();
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  async createFeedback(insertFeedback: InsertFeedback): Promise<FeedbackSubmission> {
    const submission: FeedbackSubmission = {
      id: randomUUID(),
      category: insertFeedback.category,
      message: insertFeedback.message,
      createdAt: new Date(),
    };
    this.feedback.set(submission.id, submission);
    return submission;
  }

  async listFeedback(): Promise<FeedbackSubmission[]> {
    return Array.from(this.feedback.values()).sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
  }
}

class DatabaseStorage extends MemStorage {
  private db: ReturnType<typeof drizzle>;

  constructor() {
    super();
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    this.db = drizzle(pool);
  }

  override async createFeedback(insertFeedback: InsertFeedback): Promise<FeedbackSubmission> {
    const [submission] = await this.db
      .insert(feedbackSubmissions)
      .values(insertFeedback)
      .returning();
    return submission;
  }

  override async listFeedback(): Promise<FeedbackSubmission[]> {
    return this.db
      .select()
      .from(feedbackSubmissions)
      .orderBy(desc(feedbackSubmissions.createdAt));
  }
}

export const storage: IStorage = process.env.DATABASE_URL
  ? new DatabaseStorage()
  : new MemStorage();
