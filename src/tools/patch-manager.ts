/**
 * Patch Manager
 * AST-based code patching using ts-morph.
 * Security boundary: only patches files inside ALLOWED_DIRS.
 */
import { Project } from 'ts-morph';
import { exec } from 'child_process';
import { promisify } from 'util';
import { readFile, writeFile } from 'fs/promises';
import { resolve, relative } from 'path';
import { createLogger } from '../utils/logger.js';

const execAsync = promisify(exec);
const log = createLogger('patch-manager');

/** Allowed directories for patching — security boundary */
const ALLOWED_DIRS = ['tests', 'pages'];

export class PatchManager {
  private readonly projectRoot: string;

  constructor(projectRoot = process.cwd()) {
    this.projectRoot = projectRoot;
  }

  /**
   * Find and replace a locator expression in a spec/page file via AST.
   * Returns before/after diff string.
   * SECURITY: Only patches files inside ALLOWED_DIRS.
   */
  async patchLocator(
    filePath: string,
    oldExpression: string,
    newExpression: string
  ): Promise<string> {
    this.assertInAllowedDir(filePath);

    const project = new Project({ skipAddingFilesFromTsConfig: true });
    const sourceFile = project.addSourceFileAtPath(filePath);

    let found = false;
    let beforeText = '';

    // Search CallExpression and PropertyAccessExpression nodes for oldExpression
    sourceFile.forEachDescendant((node) => {
      if (found) return;
      const text = node.getText();
      if (text.includes(oldExpression)) {
        beforeText = text;
        // Replace exact match of oldExpression within node text
        node.replaceWithText(text.replace(oldExpression, newExpression));
        found = true;
      }
    });

    if (!found) {
      throw new Error(`Locator expression not found in file: ${oldExpression}`);
    }

    await sourceFile.save();
    log.info(`Patched locator in ${filePath}`);
    return `- ${beforeText}\n+ ${newExpression}`;
  }

  /**
   * Insert a waitFor call before an action at a specific locator expression.
   * Finds the line containing the locator and inserts the wait before it.
   */
  async insertWaitBefore(
    filePath: string,
    locatorExpression: string,
    waitStatement: string
  ): Promise<string> {
    this.assertInAllowedDir(filePath);

    const content = await readFile(filePath, 'utf-8');
    const lines = content.split('\n');
    const targetIndex = lines.findIndex((l) => l.includes(locatorExpression));

    if (targetIndex === -1) {
      throw new Error(`Locator expression not found for wait insertion: ${locatorExpression}`);
    }

    // Capture indentation of target line
    const indent = lines[targetIndex].match(/^(\s*)/)?.[1] ?? '';
    lines.splice(targetIndex, 0, `${indent}${waitStatement}`);

    await writeFile(filePath, lines.join('\n'), 'utf-8');
    log.info(`Inserted wait before line ${targetIndex + 1} in ${filePath}`);
    return `+ ${indent}${waitStatement}\n  ${lines[targetIndex + 1]}`;
  }

  /**
   * Validate that a file compiles after patching.
   * Returns true if tsc --noEmit succeeds.
   */
  async validateCompiles(filePath: string): Promise<boolean> {
    try {
      const { stdout } = await execAsync(`npx tsc --noEmit 2>&1`, { cwd: this.projectRoot });
      log.debug(`tsc output: ${stdout}`);
      return true;
    } catch (err) {
      const e = err as { stdout?: string };
      log.warn(`Compile validation failed for ${filePath}: ${e.stdout ?? ''}`);
      return false;
    }
  }

  private assertInAllowedDir(filePath: string): void {
    const rel = relative(this.projectRoot, resolve(filePath));
    const isAllowed = ALLOWED_DIRS.some((dir) => rel.startsWith(dir));
    if (!isAllowed) {
      throw new Error(
        `Security: patching not allowed outside [${ALLOWED_DIRS.join(', ')}]: ${filePath}`
      );
    }
  }
}
