import type { ItemKind } from './model';

type ItemVariantSpec = {
    kind: ItemKind;
    dimensions: readonly [width: number, depth: number, height: number];
    solid: boolean;
};

// Model bounds in metres, before the item's scale and rotation.
export const SPACE_ITEM_VARIANTS = {
    writingTable: { kind: 'table', dimensions: [1.86, .72, .39], solid: true },
    rushSeat: { kind: 'rug', dimensions: [.56, .56, .105], solid: false },
    oilLamp: { kind: 'lamp', dimensions: [.23, .23, .43], solid: false },
    floorLamp: { kind: 'lamp', dimensions: [.57, .46, 1.48], solid: true },
    woodDaybed: { kind: 'bed', dimensions: [2.10, 1.03, .94], solid: true },
    robeStand: { kind: 'custom', dimensions: [.82, .43, 1.64], solid: true },
    rootStand: { kind: 'custom', dimensions: [1.10, .46, 1.13], solid: true },
    bookStand: { kind: 'table', dimensions: [.50, .50, .43], solid: true },
    cornerChest: { kind: 'custom', dimensions: [.84, .46, .46], solid: true },
    brickHearth: { kind: 'stove', dimensions: [1.94, .68, .64], solid: true },
    steamer: { kind: 'custom', dimensions: [.46, .44, .34], solid: false },
    earthenJar: { kind: 'custom', dimensions: [.46, .46, .52], solid: true },
    tripod: { kind: 'custom', dimensions: [.42, .42, .92], solid: true },
    scrollRack: { kind: 'custom', dimensions: [.95, .28, .30], solid: false },
    snackPlate: { kind: 'custom', dimensions: [.27, .24, .105], solid: false },
    roundLid: { kind: 'custom', dimensions: [.54, .54, .07], solid: false },
    bowl: { kind: 'cup', dimensions: [.20, .20, .105], solid: false },
} as const satisfies Record<string, ItemVariantSpec>;

export type SpaceItemVariant = keyof typeof SPACE_ITEM_VARIANTS;

export function getSpaceItemVariant(kind: ItemKind, variant: unknown): ItemVariantSpec | undefined {
    if (typeof variant !== 'string' || !Object.hasOwn(SPACE_ITEM_VARIANTS, variant)) return;
    const spec = SPACE_ITEM_VARIANTS[variant as SpaceItemVariant];
    return spec.kind === kind ? spec : undefined;
}
