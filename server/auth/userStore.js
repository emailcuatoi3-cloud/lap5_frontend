import { randomUUID } from "node:crypto";
import { db } from "../db.js";

const getUsers = () => db.data.users || [];

export async function findUserByEmail(email) {
    const normalized = String(email || "").trim().toLowerCase();
    if (!normalized) return null;
    return getUsers().find((u) => String(u.email || "").trim().toLowerCase() === normalized) || null;
}

export async function findUserById(id) {
    return getUsers().find((u) => u.id === id) || null;
}

export async function createUser({ email, name, passwordHash, role = "user" }) {
    const user = { id: randomUUID(), email, name, passwordHash, role, createdAt: new Date().toISOString() };
    db.data = { ...db.data, users: [...getUsers(), user] };
    await db.write();
    return user;
}

/** Cập nhật passwordHash mới cho user theo id. */
export async function updateUserPassword(userId, passwordHash) {
    const users = getUsers();
    let updatedUser = null;
    const nextUsers = users.map((user) => {
        if (user.id !== userId) return user;
        updatedUser = {
            ...user,
            passwordHash,
            updatedAt: new Date().toISOString(),
        };
        return updatedUser;
    });

    if (!updatedUser) return null;

    db.data = { ...db.data, users: nextUsers };
    await db.write();
    return updatedUser;
}

/** Bỏ passwordHash trước khi trả về client. */
export function toPublicUser({ passwordHash, ...rest }) {
    return rest;
}
