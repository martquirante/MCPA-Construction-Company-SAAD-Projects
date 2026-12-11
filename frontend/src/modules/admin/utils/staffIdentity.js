const COMPANY_PLACEHOLDER = /^mcpa (construction( and supply| & supply)?|administrator|directorate)$/i;
const COMPANY_AVATAR = /^(?:\/(?:assets|images)\/(?:mcpa-logo[^/]*|logo-white|logo-amber)\.(?:png|svg)|\/icon\.png)$/i;

export function resolveStaffDisplayName(staff) {
  const names = [staff?.fullName, staff?.full_name, staff?.name];
  const name = names.find((value) =>
    typeof value === "string" && value.trim() && !COMPANY_PLACEHOLDER.test(value.trim())
  );
  return name?.trim() || staff?.email || "Staff Member";
}

export function resolveStaffPhoto(staff) {
  const photos = [staff?.avatar_url, staff?.avatarUrl];
  const photo = photos.find((value) =>
    typeof value === "string" &&
    value.trim() &&
    !/^(null|undefined)$/i.test(value.trim()) &&
    !COMPANY_AVATAR.test(value.trim())
  );
  return photo?.trim() || null;
}
