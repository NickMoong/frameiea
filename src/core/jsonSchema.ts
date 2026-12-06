/**
 * Official Draft 2020-12 JSON Schema generator for AUF v3.
 *
 * Uses Zod v4's native `z.toJSONSchema()` directly against the canonical
 * `StoryboardDocumentV3Schema` SSOT so Python, Rust, Blender, DaVinci Resolve,
 * and LLM agents can validate `.auf.json` files without TypeScript.
 */
import { z } from 'zod'
import { AUF_SPEC_ID, AUF_V3_SCHEMA_URI, StoryboardDocumentV3Schema } from '@/core/schema'

export function generateAufV3JsonSchema(): Record<string, unknown> {
  const generated = z.toJSONSchema(StoryboardDocumentV3Schema, {
    target: 'draft-2020-12',
    unrepresentable: 'any',
  }) as Record<string, unknown>

  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: AUF_V3_SCHEMA_URI,
    title: 'AUF Storyboard Document v3 (auf/3.0)',
    description:
      'Animation & Storyboard Unified Format (AUF v3) — vendor-neutral, story-first visual narrative interchange JSON schema.',
    'x-auf-spec': AUF_SPEC_ID,
    ...generated,
  }
}
