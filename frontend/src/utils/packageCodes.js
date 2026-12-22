// Kinds of package (No. of packages: PKG, BOX, CTN ...): the ICEGATE package codes plus the ones iCAFFE also offers
// (read from iCAFFE's package list on 22-Dec-2026), so a job made in either system finds its code here. One list for
// the Bill of Entry (IGM details), the Shipping Bill (Total Packages unit) and its packing list.
// CHI, CRI, CRY and JAL are in iCAFFE as older spellings of CHT, CRT, CBY and JBL; kept so old jobs still match.
export const PACKAGE_CODES = [
  ['BAG', 'BAGS'], ['BAL', 'BAILS'], ['BDL', 'BUNDLE'], ['BGS', 'BAGS'], ['BLK', 'BULK'], ['BLO', 'STEEL BLOCKS'], ['BLS', 'BAILS'],
  ['BOU', 'BILLIONS OF UNIT'], ['BOX', 'BOXES'], ['BRL', 'BARREL'], ['BUL', 'STEEL BULKS'], ['CAN', 'CANS'], ['CAS', 'CASES'],
  ['CBY', 'CARBOYS'], ['CHI', 'CHEST'], ['CHT', 'CHEST'], ['CLS', 'COILS'], ['COL', 'COLLIES'], ['CON', 'CONTAINER'], ['CRI', 'CRATES'],
  ['CRT', 'CRATES'], ['CRY', 'CARBOYS'], ['CSK', 'WOODEN CASKS'], ['CTN', 'CARTONS'], ['CYL', 'CYLINDER'], ['DRM', 'DRUMS'],
  ['ENV', 'STEEL ENVELOPES'], ['FLK', 'FLASK'], ['FUT', 'FUTS'], ['HBK', 'HABBUCK'], ['JAL', 'JUMBLE BALE'], ['JBL', 'JUMBLE BALE'],
  ['JTA', 'JOTTA'], ['KEG', 'KEGGS'], ['LFT', 'LIFT'], ['LOG', 'LOGS'], ['NGT', 'INGOT'], ['NOS', 'NUMBERS'], ['PAI', 'PAILS'],
  ['PAL', 'PALLS'], ['PCS', 'PIECES'], ['PKG', 'PACKAGES'], ['PLT', 'PALLETS'], ['QDS', 'QUADS'], ['REL', 'REELS'], ['RLS', 'ROLLS'],
  ['SET', 'SET'], ['SHT', 'SHEETS'], ['SKD', 'SKID & SKIDDED PKGS'], ['SLB', 'SLABS'], ['TBL', 'TABLE'], ['TIN', 'TINS'], ['TRK', 'TRUNK'],
  ['UNT', 'UNITS'], ['VLS', 'VIALS'],
];

/** { value, label } for the select / combo boxes: code and name. */
export const PACKAGE_OPTIONS = PACKAGE_CODES.map(([value, name]) => ({ value, label: `${value} - ${name}` }));

export const packageName = (code) => PACKAGE_CODES.find(([packageCode]) => packageCode === String(code || '').toUpperCase())?.[1];
