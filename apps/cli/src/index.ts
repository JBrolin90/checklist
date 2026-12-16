#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Command } from 'commander';
import { registerApiCommands, type OutputWriter } from './commands/api-commands.js';
import { registerConfigCommands } from './commands/config-commands.js';
import { registerEmployeeCommands } from './commands/employee-commands.js';
import { registerLocalCommands } from './commands/local-commands.js';
import { registerTemplateCommands } from './commands/template-commands.js';
import { registerCatalogCommands } from './commands/catalog-commands.js';
import { AdminHttpClient, type AdminHttpClientOptions } from './http-client.js';

export interface CreateProgramOptions {
  clientOptions?: AdminHttpClientOptions;
  out?: OutputWriter;
}

export function createProgram(options: CreateProgramOptions = {}): Command {
  const program = new Command();
  program
    .name('checklist-admin')
    .description('Sys Admin CLI for Checklist Management System V2')
    .version('0.1.0');

  const getClient = () => new AdminHttpClient(options.clientOptions);
  registerApiCommands(program, getClient, options.out);
  registerEmployeeCommands(program, getClient, options.out);
  registerTemplateCommands(program, getClient, options.out);
  registerCatalogCommands(program, getClient, options.out);
  registerConfigCommands(program, options.out);
  registerLocalCommands(program, options.out);

  return program;
}

function isDirectExecution(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return path.resolve(entry) === path.resolve(fileURLToPath(import.meta.url));
}

if (isDirectExecution()) {
  const program = createProgram();
  program.parseAsync(process.argv).catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Error: ${message}`);
    process.exitCode = 1;
  });
}
