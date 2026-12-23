import { FileSourceStore } from "../../src/server/source-store";

export const versions = {
  original: "04577105c288404dd6d4caa568195fe92a2ae3c27014d25552662f110c4b9179",
  complete: "25b0d6bda8fad5239841e45675bf8101be61a3f9b975479c87cf420602e42126",
  research: "381dfb8ca3764fef575f634d0447484fbeefa95c55967611c0d23d23e1d2dedc",
  historical: "d0ecb9e421c353366c46eb3de298fa73507213ffba5df22aeffe35dc39c56b96",
  internship: "c1a02b52cce4bec186f9d167ad80357f23684646e6c4deaffd7f22e091975f40",
  competition: "fe4dc32f8e0720ecde5754a1dc62152a9e495e73a19aea56b569fd60d68e1d09",
  announcement: "6253d071c744e806e11c016663c561742772991b29b4aa9fc1b8f4389fe5bc4e",
} as const;
export type Scenario = keyof typeof versions;

const stores = [new FileSourceStore(process.env.CAMPUS_LUMEN_SOURCE_STORE)];
if (process.env.CAMPUS_LUMEN_PUBLIC_SNAPSHOTS)
  stores.push(new FileSourceStore(process.env.CAMPUS_LUMEN_PUBLIC_SNAPSHOTS));

export async function snapshot(name: Scenario) {
  for (const store of stores) {
    const capture = await store.get(versions[name]);
    if (capture) return capture;
  }
  throw new Error("Missing pinned public snapshot: " + name + " (" + versions[name] + ")");
}
