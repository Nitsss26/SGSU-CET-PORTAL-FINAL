/** Default examination module name, used until an administrator changes it in System Settings. */
export const DEFAULT_MODULE_NAME = process.env.NEXT_PUBLIC_MODULE_NAME || "SGSU CET Entrance Cell";
export const INSTITUTION = "Scope Global Skills University";
export const INSTITUTION_SHORT = "SGSU";

export interface Branding {
  moduleName: string;
  /** Geeks of Gurukul logo: the official file shipped with the portal, or a replacement uploaded in System Settings. */
  gogLogo: string | null;
}
/** Official Geeks of Gurukul logo provided by the organisation (public/branding/gog-logo.png). */
export const DEFAULT_GOG_LOGO = "/branding/gog-logo.png";
export const DEFAULT_BRANDING: Branding = { moduleName: DEFAULT_MODULE_NAME, gogLogo: DEFAULT_GOG_LOGO };
export const PARTNER = "Geeks of Gurukul";

/** "SGSU <module>" unless the module name already starts with SGSU. */
export function withInstitution(moduleName: string): string {
  return /^sgsu\b/i.test(moduleName.trim()) ? moduleName : `SGSU ${moduleName}`;
}
