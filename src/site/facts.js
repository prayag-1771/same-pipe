/** One building's published facts on one day, for its own assistant and for other sites'. */
export function ownFacts(site, day) {
  const d = site.days.find((x) => x.day === day) || {};
  return {
    building: site.name, kind: site.kind, day, homes: site.homes, homesDirty: d.dirty || 0, homesClean: d.clean || 0,
    homesSilent: Math.max(0, site.homes - (d.dirty || 0) - (d.clean || 0)), homesWithIllness: d.ill || "none",
    colours: d.colours || [], smell: d.smell === true, streetPipeTap: d.pipeTap || "not checked", waterArrives: site.arrives,
    repairClaim: d.repairClaim || "none",
    happenedNearUs: site.days.filter((x) => x.day <= day).flatMap((x) => (x.notices || []).map((text) => `Day ${x.day}: ${text}`)),
    page: site.page,
  };
}
