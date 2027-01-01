// Complete CAD specification extracted from MR.NARAYAN PRESENTATION LAYOUT.pdf
// Orientation verified: TOP (North) = MAIN ROAD (Otta + Shop-1 & Shop-2 shutters);
// BOTTOM (South) = BACK RESIDENTIAL LANE ENTRY (Parking gate + Lift/Stairs).

export const PROJECT_META = {
  name: "Mr. Narayan",
  tagline: "An architectural experience · Surat",
  architect: "JD Design · Sushil Patel",
  location: "Adajan, Surat",
  plot: "29'-4\" × 51'-8\" (1,516 sq.ft)",
  orientation: "Main Road Frontage (Otta & Shops) · Back Lane Residential Entry (Parking & Lift)",
  setback: "4'-7½\" – 5'-0\" West Landscaped Strip",
  core: "Aligned Lift (5'-0\" × 4'-6\") + Dog-Leg & Spiral Stairs",
};

export const LEVEL_SPECS = {
  g: {
    id: "g",
    n: "00",
    code: "Ground",
    word: "ground",
    footprint: "29'-4\" × 51'-8\"",
    summary: "Dual-frontage ground floor: Shop-1 & Shop-2 open onto the Main Road Otta plinth at the front, while the residential vehicle gate & lift foyer open from the quiet back lane.",
    rooms: [
      { name: "Otta Plinth (Main Road)", size: "23'-7\" × 5'-7\"", note: "Elevated +4½\" commercial sidewalk facing Main Road" },
      { name: "Shop-1 & Shop-2 (Main Road)", size: "11'-0\" × 16'-10\" each", note: "Twin commercial bays with rolling shutters facing Otta & rear doors to parking" },
      { name: "Parking Bay (Back Entry)", size: "22'-10\" × 21'-11\"", note: "Covered 2-car garage accessed from rear residential lane" },
      { name: "Lift, Foyer & C.Toilet", size: "5'-0\" × 4'-6\" · 5'-0\" × 4'-9\"", note: "Private residential staircase (steps 1–12) & lift lobby" },
    ],
  },
  r1: {
    id: "r1",
    n: "01",
    code: "R+1",
    word: "one",
    footprint: "24'-4\" × 45'-8\"",
    summary: "Social living floor: sunlit Living Room & planted Balcony overlook the quiet residential lane, while the Kitchen, Dining, Pooja alcove, Wash & Guest Bedroom face the Main Road side.",
    rooms: [
      { name: "Living Room (Back Lane)", size: "15'-1\" × 17'-0½\"", note: "L-sectional lounge opening through sliders onto planted balcony" },
      { name: "Planted Balcony (Back Lane)", size: "18'-10\" × 4'-7\"", note: "Cantilevered sit-out with corner planter tree & lounge chairs" },
      { name: "Kitchen & Dining", size: "12'-5\" × 15'-9\"", note: "L-counter peninsula + 4-seat dining bay (7'-7\")" },
      { name: "Pooja Alcove", size: "5'-4\" × 5'-0\"", note: "Sacred corner sanctuary north of the lift core" },
      { name: "Bedroom 1 (Main Road Side)", size: "10'-0\" × 11'-10\"", note: "Double bed + full-wall wardrobe" },
      { name: "Bath, Toilet & Rear Wash", size: "4'-6\" × 6'-4\" · 18'-4\" × 5'-7\"", note: "Separate wet core + utility veranda facing Main Road setback" },
    ],
  },
  r2: {
    id: "r2",
    n: "02",
    code: "R+2",
    word: "two",
    footprint: "24'-4\" × 45'-8\"",
    summary: "Private sleeping quarters: a Main-Road Master Suite with a full 23'-7\" balcony, a central Bedroom suite, and a spacious Back-Lane Master Suite with walk-in wardrobes and shower.",
    rooms: [
      { name: "Main-Road Balcony", size: "23'-7\" × 4'-1½\"", note: "Full-width front balcony overlooking Main Road" },
      { name: "Main-Road Master Suite", size: "16'-0\" × 13'-0\"", note: "King bed, full east wardrobe, attached bath (6'-5½\" × 8'-0\")" },
      { name: "Center Bedroom Suite", size: "11'-4\" × 10'-6\"", note: "Double bed + attached toilet (6'-5\" × 5'-0\")" },
      { name: "Back Master Suite", size: "14'-8½\" × 16'-0\"", note: "King bed, dual wardrobes, private balcony (7'-9\" × 4'-7½\")" },
      { name: "Master Bath & Shower", size: "7'-4\" × 6'-6\" · 4'-0\" × 6'-6\"", note: "Dedicated glass walk-in shower enclosure" },
    ],
  },
  r3: {
    id: "r3",
    n: "03",
    code: "R+3",
    word: "three",
    footprint: "24'-4\" × 47'-8\"",
    summary: "Lifestyle & wellness floor: a 22'-10\" × 14'-0\" Open Sky Terrace overlooking the Main Road, connected to the Private Gym & Study and a 6-recliner Home Cinema on the residential side.",
    rooms: [
      { name: "Open Sky Terrace (Main Road)", size: "22'-10\" × 14'-0\"", note: "Open-air terrace with outdoor utility sink & spiral stair to roof" },
      { name: "Gym & Study (360° Photo)", size: "11'-4\" × 15'-5\"", note: "2 treadmills, dumbbell rack, study table, fridge & overhead storage" },
      { name: "Private Home Cinema (Back Side)", size: "14'-8½\" × 17'-6\"", note: "Wide projection screen + 6 motorized recliner seats (2 rows × 3)" },
      { name: "Store & C.Toilet", size: "7'-9\" × 4'-7½\" · 5'-3\" × 3'-6\"", note: "Landing store + terrace toilet next to spiral stair" },
    ],
  },
  r4: {
    id: "r4",
    n: "04",
    code: "Terrace",
    word: "terrace",
    footprint: "22'-10\" × 34'-0\"",
    summary: "Expansive rooftop sky deck crowning the house, stepped down toward the Main-Road Lower Terrace and served directly by the Lift and Spiral Staircase.",
    rooms: [
      { name: "Lower Terrace (Main Road)", size: "24'-10\" × 14'-0\"", note: "Stepped sky deck overlooking Main Road" },
      { name: "Main Sky Terrace", size: "22'-10\" × 34'-0\"", note: "34'-6½\" structural roof deck with perimeter parapet" },
      { name: "Lift & Spiral Stair Headroom", size: "5'-0\" × 4'-6\"", note: "Enclosed rooftop vertical circulation tower" },
    ],
  },
};
