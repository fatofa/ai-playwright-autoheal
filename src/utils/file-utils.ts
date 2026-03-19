import fs from 'fs/promises';
import path from 'path';

/** Create directory and all parents (mkdir -p equivalent) */
export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

/** Read and parse a JSON file, typed as T */
export async function readJsonFile<T>(filePath: string): Promise<T> {
  const raw = await fs.readFile(filePath, 'utf-8');
  return JSON.parse(raw) as T;
}

/** Write data as formatted JSON to filePath, creating parent dirs if needed */
export async function writeJsonFile(filePath: string, data: unknown): Promise<void> {
  await ensureDir(path.dirname(filePath));
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

/**
 * Append an item to a named array inside a JSON file.
 * The file must already exist and contain a JSON object with the given arrayKey.
 */
export async function appendToJsonArray<T>(
  filePath: string,
  item: T,
  arrayKey: string
): Promise<void> {
  const data = await readJsonFile<Record<string, unknown>>(filePath);

  if (!Array.isArray(data[arrayKey])) {
    throw new Error(`Key "${arrayKey}" in ${filePath} is not an array`);
  }

  (data[arrayKey] as T[]).push(item);
  await writeJsonFile(filePath, data);
}
