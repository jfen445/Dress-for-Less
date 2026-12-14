import api from "./client";

export async function getHolidayEnabled() {
  return api.get<{ enabled: boolean }>(`/api/sanity/holiday`);
}
