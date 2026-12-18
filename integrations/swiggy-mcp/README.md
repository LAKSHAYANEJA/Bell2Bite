# `@bell2bite/swiggy-mcp` — Provider Adapter Boundary

Houses the server-side Swiggy MCP HTTP bridge (`HttpSwiggyMcpAdapter`) and clearly labelled `DemoSwiggyAdapter`, normalized directly to canonical `@bell2bite/contracts` schemas.

- Set `FOOD_PROVIDER_ADAPTER_URL` (or `SWIGGY_MCP_URL`) + optional `SWIGGY_MCP_TOKEN` in Core API to enable live `live_mcp` restaurant search.
- When unset or unreachable, Core API serves explicitly labelled `demo_adapter` / `demo_fixture` or `provider_unavailable` responses and never claims unverified live orders or prices.
