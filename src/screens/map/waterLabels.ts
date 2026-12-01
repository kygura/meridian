// Hand-placed ocean and sea names for the `water-labels` source. rank 1 = ocean (shown
// from the lowest zoom), rank 2 = open sea or gulf (from zoom 1.5), rank 3 = a small or
// enclosed sea whose name would sit on the coast before zoom 3. The Pacific appears twice so
// a name is on screen whichever side of the globe faces the viewer.

type Water = [name: string, lng: number, lat: number, rank: 1 | 2 | 3];

const WATERS: Water[] = [
  ["Pacific Ocean", -140, 8, 1],
  ["Pacific Ocean", 165, 5, 1],
  ["Atlantic Ocean", -35, 20, 1],
  ["Indian Ocean", 80, -15, 1],
  ["Arctic Ocean", 0, 83, 1],
  ["Southern Ocean", 20, -62, 1],
  ["Mediterranean Sea", 18, 34.4, 3],
  ["Caribbean Sea", -76, 15, 2],
  ["Coral Sea", 154, -17, 2],
  ["Arabian Sea", 65, 15, 2],
  ["Bay of Bengal", 88, 14, 2],
  ["South China Sea", 114, 12, 2],
  ["Tasman Sea", 161, -38, 2],
  ["Gulf of Mexico", -90, 25, 2],
  ["North Sea", 3.5, 56, 3],
];

export const WATER_LABELS: GeoJSON.FeatureCollection<GeoJSON.Point, { name: string; rank: number }> = {
  type: "FeatureCollection",
  features: WATERS.map(([name, lng, lat, rank]) => ({
    type: "Feature",
    geometry: { type: "Point", coordinates: [lng, lat] },
    properties: { name, rank },
  })),
};
