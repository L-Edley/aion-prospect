export interface PlacesTextResult {
  id: string;
  displayName: string;
  formattedAddress: string | null;
  nationalPhoneNumber: string | null;
  websiteUri: string | null;
  rating: number | null;
  userRatingCount: number | null;
  types: string[];
  openingHours: string | null;
  location: { latitude: number; longitude: number } | null;
}

export interface PlacesSearchResponse {
  places?: Array<{
    id?: string;
    displayName?: { text: string };
    formattedAddress?: string;
    nationalPhoneNumber?: string;
    websiteUri?: string;
    rating?: number;
    userRatingCount?: number;
    types?: string[];
    regularOpeningHours?: { weekdayDescriptions?: string[] };
    location?: { latitude: number; longitude: number };
  }>;
  nextPageToken?: string;
}

const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.nationalPhoneNumber",
  "places.websiteUri",
  "places.rating",
  "places.userRatingCount",
  "places.types",
  "places.regularOpeningHours",
  "places.location",
].join(",");

function getApiKey(): string {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) throw new Error("GOOGLE_PLACES_API_KEY não configurada no .env");
  return key;
}

export async function textSearch(
  nicho: string,
  cidade: string,
  pageSize = 20,
): Promise<PlacesSearchResponse> {
  const key = getApiKey();
  const url = "https://places.googleapis.com/v1/places:searchText";

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": FIELD_MASK,
    },
    body: JSON.stringify({
      textQuery: `${nicho} em ${cidade}`,
      pageSize,
      languageCode: "pt-BR",
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Google Places API error ${res.status}: ${body}`);
  }

  return res.json();
}

export async function textSearchNextPage(
  nextPageToken: string,
): Promise<PlacesSearchResponse> {
  const key = getApiKey();
  const url = "https://places.googleapis.com/v1/places:searchText";

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": FIELD_MASK,
    },
    body: JSON.stringify({
      previousPageToken: nextPageToken,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Google Places API error ${res.status}: ${body}`);
  }

  return res.json();
}

export function parsePlacesResult(
  raw: NonNullable<PlacesSearchResponse["places"]>[number],
): PlacesTextResult {
  return {
    id: raw.id ?? "",
    displayName: raw.displayName?.text ?? "",
    formattedAddress: raw.formattedAddress ?? null,
    nationalPhoneNumber: raw.nationalPhoneNumber ?? null,
    websiteUri: raw.websiteUri ?? null,
    rating: raw.rating ?? null,
    userRatingCount: raw.userRatingCount ?? null,
    types: raw.types ?? [],
    openingHours: raw.regularOpeningHours?.weekdayDescriptions?.join("; ") ?? null,
    location: raw.location ?? null,
  };
}
