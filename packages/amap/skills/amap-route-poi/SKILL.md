---
name: amap-route-poi
description: Look up addresses, nearby POIs, weather, and multi-modal route plans across China using AMap MCP.
---

# AMap Route & POI Planning

Use this skill for travel itineraries, commute checks, address resolution, and nearby POI search.

## Setup

Requires credential `AMAP_MAPS_API_KEY` (Web Service Key from lbs.amap.com) stored in Winkoo Credentials.

## Workflow

1. **Geocode & Search**: Resolve places and check nearby POIs via `mcp__amap__*`.
2. **Compare Routes**: Evaluate driving, transit, walking, or cycling duration and distance.
3. **Check Weather**: Include local weather forecasts when planning outdoor or multi-day trips.
