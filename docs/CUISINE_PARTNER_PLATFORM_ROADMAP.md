# Cuisine partner platform roadmap

**Status:** FUTURE ROADMAP (evaluation only — not built)

Consumer quality remains the priority. No enterprise dashboards, billing, or multi-tenant API gateway in this pass.

## Reusable consumer capabilities

| Capability | Reuse for partners? | Notes |
| --- | --- | --- |
| Culinary search | Yes | Catalog + dish identity |
| Ingredient / pantry match | Yes | Needs tenant isolation |
| Recipe intelligence / recommend | Yes | Natural-language request parsing |
| Substitution reasoning | Partial | Exists informally; needs API contract |
| Cooking guidance / chef actions | Yes (SDK) | Device permissions critical |
| Source-leads evidence | Conditional | Rights must be cleared first |
| Shopping / grocery propose | Possible | Partner retail integrations |

## Preconditions before any partner API

1. Tenant isolation and auth  
2. Versioned contracts + rate limits  
3. Usage metering and licensing  
4. Rights-cleared knowledge only  
5. Documented SLAs and data residency  

## Explicit non-goals now

- Billing systems  
- Partner admin consoles  
- Smart-appliance firmware integrations  
- Claiming “enterprise-ready”
