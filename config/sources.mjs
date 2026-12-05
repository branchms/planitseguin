// Edit this file to change settings. (JS module so Netlify bundles it with the functions.)
export default {
  "_note": "Calendars the nightly sweep reads. type = parser. Add a source = add a row. Distances are measured from each source's city center.",
  "sources": [
    { "id": "seguin-gov", "label": "City of Seguin calendar", "type": "civicplus", "base": "https://www.seguintexas.gov", "city": "Seguin", "monthsAhead": 5 },
    { "id": "seguin-library", "label": "Seguin Public Library", "type": "librarycalendar", "base": "https://seguin.librarycalendar.com", "city": "Seguin" },
    { "id": "visit-seguin", "label": "Visit Seguin", "type": "visitseguin", "base": "https://visitseguin.com", "city": "Seguin" },
    { "id": "newbraunfels-gov", "label": "City of New Braunfels calendar", "type": "civicplus", "base": "https://www.newbraunfels.gov", "city": "New Braunfels", "monthsAhead": 5 },
    { "id": "sanmarcos-gov", "label": "City of San Marcos calendar", "type": "civicplus", "base": "https://www.sanmarcostx.gov", "city": "San Marcos", "monthsAhead": 5 },
    { "id": "universalcity-gov", "label": "City of Universal City calendar", "type": "civicplus", "base": "https://www.universalcitytexas.gov", "city": "Universal City", "monthsAhead": 5 },
    { "id": "lockhart-gov", "label": "City of Lockhart calendar", "type": "civicplus", "base": "https://www.cityoflockhart.gov", "city": "Lockhart", "monthsAhead": 5 },
    { "id": "schertz-gov", "label": "City of Schertz calendar", "type": "revize", "base": "https://www.schertz.com", "webspace": "schertztx", "calendarPath": "/calendar/index.php", "city": "Schertz" },
    { "id": "cibolo-gov", "label": "City of Cibolo calendar", "type": "revize", "base": "https://www.cibolotx.gov", "webspace": "cibolotx", "calendarPath": "/calendar.php", "city": "Cibolo" }
  ],
  "blockedOrNotYetCovered": [
    "floresvilletx.gov (returns 403 to automated requests)",
    "sights-n-sounds.org (Cloudflare bot check)",
    "visitnewbraunfels.com, visitsanmarcos.com (JavaScript-driven listings; no feed found)",
    "San Antonio / Austin listings (covered by the live web search step, not the sweep)"
  ]
}
;
