import { MemoryStore } from "./memory-store";
import { hasSupabaseEnv, createServiceClient } from "./supabase";
import { SupabaseStore } from "./supabase-store";
import type { CrmStore } from "./store";
import { CrmService } from "./crm";

const g = globalThis as unknown as {
  __leadsCrmMemory?: MemoryStore;
  __leadsCrmStore?: CrmStore;
};

export function getStore(): CrmStore {
  if (hasSupabaseEnv()) {
    return new SupabaseStore(createServiceClient());
  }
  g.__leadsCrmMemory ??= new MemoryStore();
  return g.__leadsCrmMemory;
}

export function getCrm(): CrmService {
  return new CrmService(getStore());
}

export function usingMemoryStore() {
  return !hasSupabaseEnv();
}
