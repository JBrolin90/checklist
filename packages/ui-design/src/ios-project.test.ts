import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { colors, radii, spacing } from './index.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const IOS_ROOT = path.join(REPO_ROOT, 'apps', 'ios');

function collectSwiftFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectSwiftFiles(full, out);
    else if (entry.name.endsWith('.swift')) out.push(full);
  }
  return out;
}

function checkBalancedDelimiters(source: string): { braces: number; parens: number } {
  let braces = 0;
  let parens = 0;
  let inString = false;
  let inMultilineString = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];
    const next2 = source[i + 2];
    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inMultilineString) {
      if (ch === '\\') {
        i++;
      } else if (ch === '"' && next === '"' && next2 === '"') {
        inMultilineString = false;
        i += 2;
      }
      continue;
    }
    if (inString) {
      if (ch === '\\') {
        i++;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '/' && next === '/') {
      inLineComment = true;
      i++;
    } else if (ch === '/' && next === '*') {
      inBlockComment = true;
      i++;
    } else if (ch === '"' && next === '"' && next2 === '"') {
      inMultilineString = true;
      i += 2;
    } else if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      braces++;
    } else if (ch === '}') {
      braces--;
    } else if (ch === '(') {
      parens++;
    } else if (ch === ')') {
      parens--;
    }
  }
  return { braces, parens };
}

describe('iOS 27 SwiftUI & Liquid Glass project integrity', () => {
  it('generates GeneratedDesignTokens.swift matching @checklist/ui-design tokens', () => {
    const tokensPath = path.join(IOS_ROOT, 'ChecklistField', 'DesignSystem', 'GeneratedDesignTokens.swift');
    expect(fs.existsSync(tokensPath)).toBe(true);
    const content = fs.readFileSync(tokensPath, 'utf8');
    expect(content).toContain('enum DesignTokens');
    for (const key of Object.keys(colors.status)) {
      const camel = key.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
      expect(content).toContain(`static let ${camel} = DesignTone`);
    }
    for (const [k, v] of Object.entries(spacing)) {
      expect(content).toContain(`static let s${k}: CGFloat = ${v}`);
    }
    for (const [k, v] of Object.entries(radii)) {
      expect(content).toContain(`static let ${k}: CGFloat = ${v}`);
    }
  });

  it('targets iOS 27 SDK cleanly without UIDesignRequiresCompatibility', () => {
    const pbxprojPath = path.join(IOS_ROOT, 'ChecklistField.xcodeproj', 'project.pbxproj');
    const infoPlistPath = path.join(IOS_ROOT, 'ChecklistField', 'Info.plist');
    const projectYmlPath = path.join(IOS_ROOT, 'project.yml');

    const pbx = fs.readFileSync(pbxprojPath, 'utf8');
    const plist = fs.readFileSync(infoPlistPath, 'utf8');
    const yml = fs.readFileSync(projectYmlPath, 'utf8');

    expect(pbx).toContain('IPHONEOS_DEPLOYMENT_TARGET = 27.0;');
    expect(pbx).toContain('SDKROOT = iphoneos;');
    expect(pbx).toContain('PRODUCT_BUNDLE_IDENTIFIER = com.checklist.field;');
    expect(pbx).toContain('PBXFileSystemSynchronizedRootGroup');
    expect(pbx).not.toContain('UIDesignRequiresCompatibility');
    expect(checkBalancedDelimiters(pbx)).toEqual({ braces: 0, parens: 0 });

    expect(plist).toContain('NSCameraUsageDescription');
    expect(plist).not.toContain('UIDesignRequiresCompatibility');

    expect(yml).toContain('iOS: "27.0"');
  });

  it('enforces balanced Swift delimiters, Liquid Glass APIs, Keychain auth, and BYOD photo privacy', () => {
    const swiftFiles = collectSwiftFiles(IOS_ROOT);
    expect(swiftFiles.length).toBeGreaterThan(15);

    let combined = '';
    for (const file of swiftFiles) {
      const content = fs.readFileSync(file, 'utf8');
      combined += `\n${content}`;
      expect(checkBalancedDelimiters(content), path.relative(REPO_ROOT, file)).toEqual({
        braces: 0,
        parens: 0,
      });
      expect(content, `No PHPhotoLibrary in ${path.relative(REPO_ROOT, file)}`).not.toMatch(/PHPhotoLibrary|import Photos\b/);
      expect(content, `No camera roll write in ${path.relative(REPO_ROOT, file)}`).not.toContain('UIImageWriteToSavedPhotosAlbum');
    }

    expect(combined).toContain('GlassEffectContainer');
    expect(combined).toContain('.glassEffect(');
    expect(combined).toContain('.tabBarMinimizeBehavior(');
    expect(combined).toContain('.buttonStyle(.glass');
    expect(combined).toContain('SecItemAdd');
    expect(combined).toContain('SecItemCopyMatching');
  });
});
