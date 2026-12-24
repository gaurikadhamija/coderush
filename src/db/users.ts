import { db } from './index.ts';
import { users } from './schema.ts';
import { eq } from 'drizzle-orm';

export async function getOrCreateFirebaseUser(uid: string, email: string, name?: string) {
  const normalizedEmail = email.toLowerCase();
  const existingByEmail = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existingByEmail[0]) {
    const updated = await db
      .update(users)
      .set({ uid })
      .where(eq(users.user_id, existingByEmail[0].user_id))
      .returning();
    return updated[0];
  }

  const inserted = await db
    .insert(users)
    .values({
      uid,
      email: normalizedEmail,
      name: name || normalizedEmail.split('@')[0],
      password_hash: 'FIREBASE_OAUTH_USER',
      role: 'farmer',
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email: normalizedEmail },
    })
    .returning();

  return inserted[0];
}
