import { eq, and, desc } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  InsertUser,
  users,
  workspaces,
  InsertWorkspace,
  whatsappInstances,
  InsertWhatsappInstance,
  contacts,
  InsertContact,
  conversations,
  InsertConversation,
  messages,
  InsertMessage,
  botConfigs,
  InsertBotConfig,
  conversationFlows,
  InsertConversationFlow,
  campaigns,
  InsertCampaign,
} from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }
    if (user.workspaceId !== undefined) {
      values.workspaceId = user.workspaceId;
      updateSet.workspaceId = user.workspaceId;
    }
    if (user.workspaceRole !== undefined) {
      values.workspaceRole = user.workspaceRole;
      updateSet.workspaceRole = user.workspaceRole;
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// Workspace functions
export async function getWorkspaceById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(workspaces).where(eq(workspaces.id, id)).limit(1);
  if (result[0] && result[0].metadata) {
    // Parsear JSON string de volta para objeto
    try {
      result[0].metadata = JSON.parse(result[0].metadata as any);
    } catch (e) {
      result[0].metadata = null;
    }
  }
  return result[0];
}

export async function updateWorkspace(id: number, data: { name?: string; metadata?: any }) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const updateData: any = {};
  if (data.name !== undefined) updateData.name = data.name;
  if (data.metadata !== undefined) {
    // Converter objeto para JSON string antes de salvar
    updateData.metadata = JSON.stringify(data.metadata);
  }
  
  await db.update(workspaces)
    .set(updateData)
    .where(eq(workspaces.id, id));
}

export async function createWorkspace(workspace: InsertWorkspace) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const result = await db.insert(workspaces).values(workspace);
  return result[0].insertId;
}

export async function getWorkspacesByOwnerId(ownerId: number) {
  const db = await getDb();
  if (!db) return [];
  
  return db.select().from(workspaces).where(eq(workspaces.ownerId, ownerId));
}

// WhatsApp Instance functions
export async function createWhatsappInstance(instance: InsertWhatsappInstance) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const result = await db.insert(whatsappInstances).values(instance);
  return result[0].insertId;
}

export async function getWhatsappInstancesByWorkspace(workspaceId: number) {
  const db = await getDb();
  if (!db) return [];
  
  return db.select().from(whatsappInstances).where(eq(whatsappInstances.workspaceId, workspaceId));
}

export async function getWhatsappInstanceByKey(instanceKey: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(whatsappInstances).where(eq(whatsappInstances.instanceKey, instanceKey)).limit(1);
  return result[0];
}

export async function updateWhatsappInstanceStatus(id: number, status: string, phoneNumber?: string, qrCode?: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const updateData: any = { status: status as any, updatedAt: new Date() };
  if (qrCode !== undefined) updateData.qrCode = qrCode;
  if (phoneNumber !== undefined) updateData.phoneNumber = phoneNumber;
  
  await db.update(whatsappInstances)
    .set(updateData)
    .where(eq(whatsappInstances.id, id));
}

export async function deleteWhatsappInstance(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.delete(whatsappInstances).where(eq(whatsappInstances.id, id));
}

// Contact functions
export async function createContact(contact: InsertContact) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const result = await db.insert(contacts).values(contact);
  return result[0].insertId;
}

export async function getContactsByWorkspace(workspaceId: number) {
  const db = await getDb();
  if (!db) return [];
  
  return db.select().from(contacts)
    .where(eq(contacts.workspaceId, workspaceId))
    .orderBy(desc(contacts.updatedAt));
}

export async function getContactByNumber(workspaceId: number, whatsappNumber: string) {
  const db = await getDb();
  if (!db) return undefined;
  
  const result = await db.select().from(contacts)
    .where(and(
      eq(contacts.workspaceId, workspaceId),
      eq(contacts.whatsappNumber, whatsappNumber)
    ))
    .limit(1);
  
  return result[0];
}

export async function updateContactKanbanStatus(id: number, status: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.update(contacts)
    .set({ kanbanStatus: status, updatedAt: new Date() })
    .where(eq(contacts.id, id));
}

// Conversation functions
export async function createConversation(conversation: InsertConversation) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const result = await db.insert(conversations).values(conversation);
  return result[0].insertId;
}

export async function getConversationsByWorkspace(workspaceId: number, status?: string) {
  const db = await getDb();
  if (!db) return [];
  
  if (status) {
    return db.select().from(conversations)
      .where(and(
        eq(conversations.workspaceId, workspaceId),
        eq(conversations.status, status as any)
      ))
      .orderBy(desc(conversations.lastMessageAt));
  }
  
  return db.select().from(conversations)
    .where(eq(conversations.workspaceId, workspaceId))
    .orderBy(desc(conversations.lastMessageAt));
}

export async function updateConversationStatus(id: number, status: string, assignedToId?: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const updateData: any = { status, updatedAt: new Date() };
  if (assignedToId !== undefined) {
    updateData.assignedToId = assignedToId;
  }
  
  await db.update(conversations)
    .set(updateData)
    .where(eq(conversations.id, id));
}

// Message functions
export async function createMessage(message: InsertMessage) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const result = await db.insert(messages).values(message);
  
  // Update conversation lastMessageAt
  await db.update(conversations)
    .set({ lastMessageAt: new Date() })
    .where(eq(conversations.id, message.conversationId));
  
  return result[0].insertId;
}

export async function getMessagesByConversation(conversationId: number) {
  const db = await getDb();
  if (!db) return [];
  
  return db.select().from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(messages.sentAt);
}

// Bot Config functions
export async function getBotConfigByWorkspace(workspaceId: number) {
  const db = await getDb();
  if (!db) return undefined;
  
  const result = await db.select().from(botConfigs)
    .where(eq(botConfigs.workspaceId, workspaceId))
    .limit(1);
  
  return result[0];
}

export async function upsertBotConfig(config: InsertBotConfig) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.insert(botConfigs).values(config)
    .onDuplicateKeyUpdate({
      set: {
        masterPrompt: config.masterPrompt,
        transferRules: config.transferRules,
        isActive: config.isActive,
        updatedAt: new Date(),
      }
    });
}

// Conversation Flow functions
export async function getFlowsByWorkspace(workspaceId: number) {
  const db = await getDb();
  if (!db) return [];
  
  return db.select().from(conversationFlows)
    .where(eq(conversationFlows.workspaceId, workspaceId))
    .orderBy(desc(conversationFlows.updatedAt));
}

// Campaign functions
export async function getCampaignsByWorkspace(workspaceId: number) {
  const db = await getDb();
  if (!db) return [];
  
  return db.select().from(campaigns)
    .where(eq(campaigns.workspaceId, workspaceId))
    .orderBy(desc(campaigns.createdAt));
}



// User management functions
export async function getUsersByWorkspace(workspaceId: number) {
  const db = await getDb();
  if (!db) return [];
  
  return db.select().from(users)
    .where(eq(users.workspaceId, workspaceId))
    .orderBy(desc(users.createdAt));
}

export async function updateUserStatus(userId: number, status: "pending" | "approved" | "blocked") {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.update(users)
    .set({ status, updatedAt: new Date() })
    .where(eq(users.id, userId));
}

