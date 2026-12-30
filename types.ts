// types.ts
export interface MarkerImage {
  id: number;
  markerId: number;
  uri: string;
  createdAt: string;
}

export interface MarkerData {
  id: number;
  latitude: number;
  longitude: number;
  title: string | null;
  createdAt: string;
}

export interface RootStackParamList {
  index: undefined;
  'marker/[id]': { id: string };
}