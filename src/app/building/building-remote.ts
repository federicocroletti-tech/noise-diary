import { Injectable } from '@angular/core';
import type { BuildingRegistry } from './building.model';

type DatabaseError = { message: string; code?: string } | null;

async function databaseClient() {
  const { neonClient } = await import('../services/neon-client');
  return neonClient;
}

function isMissingTable(error: { message: string; code?: string }): boolean {
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /does not exist|could not find the table/i.test(error.message)
  );
}

function throwBuildingError(error: DatabaseError, action: string): void {
  if (error && isMissingTable(error)) {
    throw new Error(
      `Impossibile ${action} la palazzina dell’account: la tabella non è ancora attiva nel database (migrazione 004_building_registry.sql).`,
    );
  }
  if (error) {
    throw new Error(`Impossibile ${action} la palazzina dell’account: ${error.message}`);
  }
}

/**
 * Elimina la palazzina dell'account. `ignoreMissingTable` evita che l'eliminazione del diario
 * fallisca se la migrazione 003 non è ancora stata applicata.
 */
export async function deleteAccountBuilding(
  options: { ignoreMissingTable?: boolean } = {},
): Promise<void> {
  const client = await databaseClient();
  // Filtro richiesto dall'API; il perimetro è garantito dalla policy RLS sul titolare.
  const { error } = await client.from('diary_buildings').delete().neq('user_id', '');
  if (error && options.ignoreMissingTable && isMissingTable(error)) {
    return;
  }
  throwBuildingError(error, 'eliminare');
}

/** Palazzina conservata nell'account (una riga per utente, RLS sul titolare). */
@Injectable({ providedIn: 'root' })
export class NeonBuildingRemote {
  async loadBuilding(): Promise<unknown> {
    const client = await databaseClient();
    const { data, error } = await client.from('diary_buildings').select('payload').limit(1);
    throwBuildingError(error, 'leggere');
    return data?.[0]?.payload ?? null;
  }

  async saveBuilding(registry: BuildingRegistry): Promise<void> {
    const client = await databaseClient();
    const { error } = await client
      .from('diary_buildings')
      .upsert(
        { payload: registry, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' },
      );
    throwBuildingError(error, 'salvare');
  }

  deleteBuilding(): Promise<void> {
    return deleteAccountBuilding();
  }
}
