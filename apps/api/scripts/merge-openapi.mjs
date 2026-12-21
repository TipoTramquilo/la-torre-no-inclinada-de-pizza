import fs from 'node:fs';
import path from 'node:path';
import yaml from 'yaml';

const API_DIR = path.resolve(import.meta.dirname, '..', 'api');

function rewriteRefs(obj) {
  if (obj === null || typeof obj !== 'object') return obj;

  if (Array.isArray(obj)) {
    return obj.map(rewriteRefs);
  }

  const result = {};
  for (const [key, value] of Object.entries(obj)) {
    if (key === '$ref' && typeof value === 'string' && value.startsWith('./openapi.yaml#')) {
      result[key] = value.replace('./openapi.yaml', '');
    } else {
      result[key] = rewriteRefs(value);
    }
  }
  return result;
}

const basePath = path.join(API_DIR, 'openapi.yaml');
const base = yaml.parse(fs.readFileSync(basePath, 'utf8'));

// Todos los archivos .yaml de dominio en api/ excepto openapi.yaml y openapi-merged.yaml
const domainFiles = fs
  .readdirSync(API_DIR)
  .filter((file) => file.endsWith('.yaml') && file !== 'openapi.yaml' && file !== 'openapi-merged.yaml')
  .sort();

const allPaths = {};

for (const file of domainFiles) {
  const filePath = path.join(API_DIR, file);
  const content = yaml.parse(fs.readFileSync(filePath, 'utf8'));
  if (!content || typeof content !== 'object') continue;

  for (const [route, definition] of Object.entries(content)) {
    if (route.startsWith('/')) {
      allPaths[route] = rewriteRefs(definition);
    }
  }
}

const merged = {
  ...base,
  paths: allPaths,
};

const outputPath = path.join(API_DIR, 'openapi-merged.yaml');
const output = yaml.stringify(merged, {
  lineWidth: 0,
  noRefs: true,
  quotingType: '"',
  forceQuotes: false,
});

fs.writeFileSync(outputPath, output);
console.log(
  `Merge: ${domainFiles.length} dominios -> ${Object.keys(allPaths).length} paths -> api/openapi-merged.yaml`,
);
