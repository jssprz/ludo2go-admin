import { describe, expect, it } from 'vitest';

import { buildVariantPriceRuleCategoryUpdate } from '@/lib/pricing/variant-price-rules';

describe('buildVariantPriceRuleCategoryUpdate', () => {
  it('returns no category fields when the payload does not include them', () => {
    expect(buildVariantPriceRuleCategoryUpdate({ name: 'Rule' })).toEqual({});
  });

  it('updates only the category fields present in the payload, trimming and dropping blanks', () => {
    expect(
      buildVariantPriceRuleCategoryUpdate({
        allowedGameCategoryIds: [' cat-1 ', '', 'cat-2'],
      })
    ).toEqual({ allowedGameCategoryIds: ['cat-1', 'cat-2'] });
  });

  it('clears a category list when an empty array is sent', () => {
    expect(
      buildVariantPriceRuleCategoryUpdate({ excludedGameCategoryIds: [] })
    ).toEqual({ excludedGameCategoryIds: [] });
  });
});
