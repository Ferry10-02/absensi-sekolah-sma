import crypto from "node:crypto";
import type { AnySupabaseClient } from "../src/config/supabase.js";

export interface MockDbTables {
  profiles: Record<string, unknown>[];
  teachers: Record<string, unknown>[];
  students: Record<string, unknown>[];
  classes: Record<string, unknown>[];
  subjects: Record<string, unknown>[];
  teacher_assignments: Record<string, unknown>[];
  schedules: Record<string, unknown>[];
  attendance_sessions: Record<string, unknown>[];
  attendance_records: Record<string, unknown>[];
  notifications: Record<string, unknown>[];
  audit_logs: Record<string, unknown>[];
}

export interface MockAuthUser {
  id: string;
  email: string;
  password: string;
  token: string;
}

/**
 * In-memory Mock Supabase Client khusus pengujian otomatis Vitest + Supertest.
 * Mendukung query select/join relasi sederhana, filter eq/neq/in/gte/lte, order, insert, update, upsert, delete, serta auth.
 */
export function createMockSupabase(
  db: MockDbTables,
  authUsers: MockAuthUser[],
): { admin: AnySupabaseClient; auth: AnySupabaseClient } {
  function attachRelations(table: keyof MockDbTables, row: Record<string, unknown>) {
    const copy: Record<string, unknown> = { ...row };

    if (table === "teachers") {
      copy.profiles =
        db.profiles.find((p) => p.id === row.profile_id) ?? null;
    } else if (table === "students") {
      copy.profiles =
        db.profiles.find((p) => p.id === row.profile_id) ?? null;
      copy.classes = db.classes.find((c) => c.id === row.class_id) ?? null;
    } else if (table === "classes") {
      const t = db.teachers.find((x) => x.id === row.homeroom_teacher_id);
      copy.teachers = t
        ? {
            ...t,
            profiles: db.profiles.find((p) => p.id === t.profile_id) ?? null,
          }
        : null;
    } else if (table === "teacher_assignments") {
      const cls = db.classes.find((c) => c.id === row.class_id);
      const t = cls
        ? db.teachers.find((x) => x.id === cls.homeroom_teacher_id)
        : null;
      copy.classes = cls
        ? {
            ...cls,
            teachers: t
              ? {
                  ...t,
                  profiles:
                    db.profiles.find((p) => p.id === t.profile_id) ?? null,
                }
              : null,
          }
        : null;
      copy.subjects =
        db.subjects.find((s) => s.id === row.subject_id) ?? null;
    } else if (table === "schedules") {
      copy.classes = db.classes.find((c) => c.id === row.class_id) ?? null;
      copy.subjects = db.subjects.find((s) => s.id === row.subject_id) ?? null;
      const t = db.teachers.find((x) => x.id === row.teacher_id);
      copy.teachers = t
        ? {
            ...t,
            profiles: db.profiles.find((p) => p.id === t.profile_id) ?? null,
          }
        : null;
    } else if (table === "attendance_sessions") {
      copy.classes = db.classes.find((c) => c.id === row.class_id) ?? null;
      copy.subjects = db.subjects.find((s) => s.id === row.subject_id) ?? null;
      const t = db.teachers.find((x) => x.id === row.teacher_id);
      copy.teachers = t
        ? {
            ...t,
            profiles: db.profiles.find((p) => p.id === t.profile_id) ?? null,
          }
        : null;
    } else if (table === "attendance_records") {
      const st = db.students.find((x) => x.id === row.student_id);
      copy.students = st
        ? {
            ...st,
            profiles: db.profiles.find((p) => p.id === st.profile_id) ?? null,
          }
        : null;
      const sess = db.attendance_sessions.find((x) => x.id === row.session_id);
      const sessTeacher = sess
        ? db.teachers.find((x) => x.id === sess.teacher_id)
        : null;
      copy.attendance_sessions = sess
        ? {
            ...sess,
            subjects:
              db.subjects.find((s) => s.id === sess.subject_id) ?? null,
            teachers: sessTeacher
              ? {
                  ...sessTeacher,
                  profiles:
                    db.profiles.find((p) => p.id === sessTeacher.profile_id) ??
                    null,
                }
              : null,
          }
        : null;
    }

    return copy;
  }

  function getNestedField(obj: Record<string, unknown>, path: string): unknown {
    return path.split(".").reduce<unknown>((acc, key) => {
      if (acc && typeof acc === "object") {
        return (acc as Record<string, unknown>)[key];
      }
      return undefined;
    }, obj);
  }

  function createQueryBuilder(table: keyof MockDbTables) {
    type FilterFn = (row: Record<string, unknown>) => boolean;
    const filters: FilterFn[] = [];
    const orders: { column: string; ascending: boolean }[] = [];
    let mode: "select" | "insert" | "update" | "upsert" | "delete" = "select";
    let payload: unknown = null;
    let upsertOnConflict = "";
    let wantSingle: "none" | "single" | "maybeSingle" = "none";
    let headOnly = false;
    let wantCount = false;
    let limitCount: number | null = null;

    const execute = async () => {
      const rows = db[table];

      const matches = (row: Record<string, unknown>) => {
        const hydrated = attachRelations(table, row);
        return filters.every((fn) => fn(hydrated));
      };

      if (mode === "insert") {
        const list = Array.isArray(payload) ? payload : [payload];
        const inserted: Record<string, unknown>[] = [];
        for (const item of list) {
          const now = new Date().toISOString();
          const newRow: Record<string, unknown> = {
            id: (item as Record<string, unknown>).id ?? crypto.randomUUID(),
            created_at: now,
            updated_at: now,
            ...(item as Record<string, unknown>),
          };
          rows.push(newRow);
          inserted.push(attachRelations(table, newRow));
        }
        return formatResult(inserted);
      }

      if (mode === "upsert") {
        const list = Array.isArray(payload) ? payload : [payload];
        const conflictCols = upsertOnConflict
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean);
        const affected: Record<string, unknown>[] = [];

        for (const item of list) {
          const obj = item as Record<string, unknown>;
          const now = new Date().toISOString();
          const existingIdx =
            conflictCols.length > 0
              ? rows.findIndex((r) =>
                  conflictCols.every((col) => r[col] === obj[col]),
                )
              : -1;

          if (existingIdx >= 0) {
            rows[existingIdx] = {
              ...rows[existingIdx],
              ...obj,
              updated_at: now,
            };
            affected.push(attachRelations(table, rows[existingIdx]));
          } else {
            const newRow: Record<string, unknown> = {
              id: obj.id ?? crypto.randomUUID(),
              created_at: now,
              updated_at: now,
              ...obj,
            };
            rows.push(newRow);
            affected.push(attachRelations(table, newRow));
          }
        }
        return formatResult(affected);
      }

      if (mode === "update") {
        const patch = payload as Record<string, unknown>;
        const now = new Date().toISOString();
        const updated: Record<string, unknown>[] = [];
        for (let i = 0; i < rows.length; i++) {
          if (matches(rows[i])) {
            rows[i] = { ...rows[i], ...patch, updated_at: now };
            updated.push(attachRelations(table, rows[i]));
          }
        }
        return formatResult(updated);
      }

      if (mode === "delete") {
        const kept: Record<string, unknown>[] = [];
        const deleted: Record<string, unknown>[] = [];
        for (const r of rows) {
          if (matches(r)) deleted.push(attachRelations(table, r));
          else kept.push(r);
        }
        db[table] = kept;
        return formatResult(deleted);
      }

      // SELECT
      const selected = rows
        .map((r) => attachRelations(table, r))
        .filter((hydrated) => filters.every((fn) => fn(hydrated)));

      for (const ord of [...orders].reverse()) {
        selected.sort((a, b) => {
          const av = String(getNestedField(a, ord.column) ?? "");
          const bv = String(getNestedField(b, ord.column) ?? "");
          return ord.ascending ? av.localeCompare(bv) : bv.localeCompare(av);
        });
      }

      const finalSelected =
        limitCount !== null ? selected.slice(0, limitCount) : selected;
      return formatResult(finalSelected);
    };

    function formatResult(resultRows: Record<string, unknown>[]) {
      const count = wantCount ? resultRows.length : null;
      if (headOnly) {
        return { data: null, error: null, count };
      }
      if (wantSingle === "single") {
        if (resultRows.length === 0) {
          return {
            data: null,
            error: { message: "Row not found", code: "PGRST116" },
            count,
          };
        }
        return { data: resultRows[0], error: null, count };
      }
      if (wantSingle === "maybeSingle") {
        return { data: resultRows[0] ?? null, error: null, count };
      }
      return { data: resultRows, error: null, count };
    }

    const builder = {
      select(_cols?: string, opts?: { count?: "exact"; head?: boolean }) {
        if (opts?.count) wantCount = true;
        if (opts?.head) headOnly = true;
        return builder;
      },
      insert(data: unknown) {
        mode = "insert";
        payload = data;
        return builder;
      },
      upsert(data: unknown, opts?: { onConflict?: string }) {
        mode = "upsert";
        payload = data;
        upsertOnConflict = opts?.onConflict ?? "";
        return builder;
      },
      update(data: unknown) {
        mode = "update";
        payload = data;
        return builder;
      },
      delete() {
        mode = "delete";
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push((r) => getNestedField(r, col) === val);
        return builder;
      },
      neq(col: string, val: unknown) {
        filters.push((r) => getNestedField(r, col) !== val);
        return builder;
      },
      in(col: string, vals: unknown[]) {
        filters.push((r) => vals.includes(getNestedField(r, col)));
        return builder;
      },
      gte(col: string, val: unknown) {
        filters.push((r) => String(getNestedField(r, col) ?? "") >= String(val));
        return builder;
      },
      lte(col: string, val: unknown) {
        filters.push((r) => String(getNestedField(r, col) ?? "") <= String(val));
        return builder;
      },
      order(column: string, opts?: { ascending?: boolean }) {
        orders.push({ column, ascending: opts?.ascending !== false });
        return builder;
      },
      limit(count: number) {
        limitCount = count;
        return builder;
      },
      single() {
        wantSingle = "single";
        return execute();
      },
      maybeSingle() {
        wantSingle = "maybeSingle";
        return execute();
      },
      then<TResult1 = unknown, TResult2 = never>(
        onfulfilled?: ((value: unknown) => TResult1 | PromiseLike<TResult1>) | null,
        onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
      ) {
        return execute().then(onfulfilled, onrejected);
      },
    };

    return builder;
  }

  const client = {
    from: (table: keyof MockDbTables) => createQueryBuilder(table),
    auth: {
      signInWithPassword: async ({
        email,
        password,
      }: {
        email: string;
        password: string;
      }) => {
        const found = authUsers.find(
          (u) =>
            u.email.toLowerCase() === email.toLowerCase() &&
            u.password === password,
        );
        if (!found) {
          return {
            data: { user: null, session: null },
            error: { message: "Invalid login credentials" },
          };
        }
        return {
          data: {
            user: { id: found.id, email: found.email },
            session: {
              access_token: found.token,
              refresh_token: `refresh-${found.token}`,
              expires_in: 3600,
            },
          },
          error: null,
        };
      },
      getUser: async (token: string) => {
        const found = authUsers.find((u) => u.token === token);
        if (!found) {
          return { data: { user: null }, error: { message: "Invalid JWT" } };
        }
        return {
          data: { user: { id: found.id, email: found.email } },
          error: null,
        };
      },
      refreshSession: async ({ refresh_token }: { refresh_token: string }) => {
        const found = authUsers.find(
          (u) => `refresh-${u.token}` === refresh_token,
        );
        if (!found) {
          return {
            data: { user: null, session: null },
            error: { message: "Invalid refresh token" },
          };
        }
        return {
          data: {
            user: { id: found.id, email: found.email },
            session: {
              access_token: found.token,
              refresh_token: `refresh-${found.token}`,
              expires_in: 3600,
            },
          },
          error: null,
        };
      },
      admin: {
        createUser: async ({
          email,
          password,
        }: {
          email: string;
          password: string;
        }) => {
          const exists = authUsers.some(
            (u) => u.email.toLowerCase() === email.toLowerCase(),
          );
          if (exists) {
            return {
              data: { user: null },
              error: { message: "Email sudah terdaftar." },
            };
          }
          const id = crypto.randomUUID();
          authUsers.push({ id, email, password, token: `tok-${id}` });
          return { data: { user: { id, email } }, error: null };
        },
        updateUserById: async (id: string, attrs: { password?: string }) => {
          const found = authUsers.find((u) => u.id === id);
          if (!found) {
            return { data: null, error: { message: "User tidak ditemukan." } };
          }
          if (attrs.password) found.password = attrs.password;
          return { data: { user: { id: found.id } }, error: null };
        },
        deleteUser: async (id: string) => {
          const idx = authUsers.findIndex((u) => u.id === id);
          if (idx >= 0) authUsers.splice(idx, 1);
          return { data: {}, error: null };
        },
      },
    },
  };

  return {
    admin: client as unknown as AnySupabaseClient,
    auth: client as unknown as AnySupabaseClient,
  };
}
