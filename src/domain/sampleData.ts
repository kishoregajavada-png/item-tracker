import { buildTagsFromAttributes, INTAKE_AGENT_NAME } from "../agents/intake";
import { PRESET_IMAGES } from "./constants";
import type { AuditEntry, IntakeReportInput, Item } from "./types";

function presetById(id: string) {
  return PRESET_IMAGES.find((p) => p.id === id) ?? PRESET_IMAGES[0];
}

export function createSampleCampusData(now: Date = new Date()): {
  items: Item[];
  auditEntries: AuditEntry[];
} {
  const minutesAgo = (mins: number) =>
    new Date(now.getTime() - mins * 60_000).toISOString();

  const idPreset = presetById("preset-id-card");
  const backpackPreset = presetById("preset-backpack");
  const bottlePreset = presetById("preset-bottle");
  const earbudsPreset = presetById("preset-earbuds");

  const specs: Array<{
    id: string;
    minutesAgo: number;
    input: IntakeReportInput;
  }> = [
    {
      id: "sample-id-card",
      minutesAgo: 45,
      input: {
        kind: "lost",
        title: "Campus ID Card",
        category: "ID/Cards",
        publicDescription:
          "Lost student campus ID card #20248812 in a clear sleeve near the Library main entrance.",
        imageUrl: idPreset.dataUrl,
        presetId: idPreset.id,
        declaredColors: [...idPreset.colors],
        location: "Library",
        occurredAt: minutesAgo(45),
        hiddenDetails: {
          serialDigits: "8812",
          stickersMarks: "gold star sticker on back",
          freeText: "blue lanyard clip attached",
        },
      },
    },
    {
      id: "sample-backpack",
      minutesAgo: 35,
      input: {
        kind: "lost",
        title: "Black Backpack",
        category: "Bags/Wallets",
        publicDescription:
          "Matte black canvas backpack left in Lecture Hall 2 with a silver zipper pull and padded laptop case.",
        imageUrl: backpackPreset.dataUrl,
        presetId: backpackPreset.id,
        declaredColors: [...backpackPreset.colors],
        location: "Lecture Hall",
        occurredAt: minutesAgo(35),
        hiddenDetails: {
          pocketContents: "front pocket: blue pen and a library card",
          stickersMarks: "small rocket patch inside top flap",
          freeText: "spare USB-C cable in side sleeve",
        },
      },
    },
    {
      id: "sample-bottle",
      minutesAgo: 25,
      input: {
        kind: "found",
        title: "Steel Water Bottle",
        category: "Bottles/Accessories",
        publicDescription:
          "Found brushed steel water bottle near the Cafeteria with a matte black cap and geometric mountain sticker.",
        imageUrl: bottlePreset.dataUrl,
        presetId: bottlePreset.id,
        declaredColors: [...bottlePreset.colors],
        location: "Cafeteria",
        occurredAt: minutesAgo(25),
        hiddenDetails: {
          stickersMarks: "initials K.R. etched on bottom",
          caseColor: "black silicone base boot",
          freeText: "small dent along the bottom rim",
        },
      },
    },
    {
      id: "sample-earbuds",
      minutesAgo: 20,
      input: {
        kind: "found",
        title: "Wireless Earbuds",
        category: "Electronics",
        publicDescription:
          "Found wireless earbuds in a matte charging case near Lab Block 1 bench with a tiny scratch on the lid.",
        imageUrl: earbudsPreset.dataUrl,
        presetId: earbudsPreset.id,
        declaredColors: [...earbudsPreset.colors],
        location: "Lab Block",
        occurredAt: minutesAgo(20),
        hiddenDetails: {
          serialDigits: "4910",
          stickersMarks: "tiny scratch near lid hinge",
          lockScreenHint: "Bluetooth name CampusBuds",
          freeText: "green LED indicator blinks when opened",
        },
      },
    },
  ];

  const items: Item[] = [];
  const auditEntries: AuditEntry[] = [];

  for (const spec of specs) {
    const tags = buildTagsFromAttributes(
      spec.input,
      spec.input.declaredColors ?? ["gray"],
    );
    const createdAt = minutesAgo(spec.minutesAgo - 2);
    items.push({
      id: spec.id,
      kind: spec.input.kind,
      title: spec.input.title,
      category: spec.input.category,
      publicDescription: spec.input.publicDescription,
      imageUrl: spec.input.imageUrl ?? "",
      location: spec.input.location,
      occurredAt: spec.input.occurredAt,
      hiddenDetails: spec.input.hiddenDetails,
      tags,
      status: "Reported",
      createdAt,
    });

    auditEntries.push({
      id: `audit-sample-${spec.id}`,
      timestamp: createdAt,
      actor: INTAKE_AGENT_NAME,
      action: "Intake completed",
      itemId: spec.id,
      detail: `Sample campus report registered (${spec.input.kind}, ${spec.input.category}, ${spec.input.location}${tags.isSensitive ? ", privacy-masked" : ""}).`,
    });
  }

  return { items, auditEntries };
}
