import { z } from 'zod';
import {
  AbuseReportResponseSchema,
  ApiErrorResponseSchema,
  AssistantInterpretRequestSchema,
  AssistantInterpretResponseSchema,
  AuthSessionResponseSchema,
  BlockEntrySchema,
  CampusOrderSchema,
  CampusSpotSchema,
  ClientMetricIngestRequestSchema,
  CollegeSummarySchema,
  CompleteOnboardingRequestSchema,
  CraveGraphInsightsResponseSchema,
  CreateBlockRequestSchema,
  CreateCampusOrderRequestSchema,
  CreateCampusSpotRequestSchema,
  CreateJoinRequestSchema,
  CreateOpenTableRequestSchema,
  CreateReportRequestSchema,
  DecideJoinRequestSchema,
  DeleteAccountResponseSchema,
  DemoSessionRequestSchema,
  DemoSessionResponseSchema,
  DiscoveryRestaurantsResponseSchema,
  EventIngestResponseSchema,
  FoodInteractionEventInputSchema,
  ForgotPasswordRequestSchema,
  InviteVendorStaffRequestSchema,
  JoinRequestSchema,
  LoginPasswordRequestSchema,
  MealWindowsResponseSchema,
  MeResponseSchema,
  NotificationsListResponseSchema,
  OpenTableDetailSchema,
  OpenTableListResponseSchema,
  OpenTablePublicSummarySchema,
  PartnerTableReservationDecisionRequestSchema,
  PlaceSearchCandidateSchema,
  PutTimetableRequestSchema,
  RegisterAccountRequestSchema,
  RegisterAccountResponseSchema,
  ResendOtpRequestSchema,
  ResetPasswordWithOtpRequestSchema,
  ResolveCollegeRequestSchema,
  StartSwiggyOAuthRequestSchema,
  StartSwiggyOAuthResponseSchema,
  SwiggyMcpConnectionStatusSchema,
  TimetableResponseSchema,
  UpdateCampusOrderStatusRequestSchema,
  UpdateConsentRequestSchema,
  UpdatePreferencesRequestSchema,
  UpsertVendorMenuItemRequestSchema,
  UpsertVendorVenueRequestSchema,
  VendorDashboardResponseSchema,
  VendorMenuItemSchema,
  VendorStaffMemberSchema,
  VendorVenueSchema,
  VerifyEmailOtpRequestSchema,
  type AssistantInterpretRequest,
  type BudgetBand,
  type CampusZone,
  type CompleteOnboardingRequest,
  type CreateOpenTableRequest,
  type DemoAccountKey,
  type ErrorCode,
  type FoodInteractionEventInput,
  type ForgotPasswordRequest,
  type JoinRequestDecision,
  type LoginPasswordRequest,
  type PutTimetableRequest,
  type RegisterAccountRequest,
  type ReportReasonCode,
  type ReportTargetType,
  type ResetPasswordWithOtpRequest,
  type TimeBucket,
  type UpdateConsentRequest,
  type UpdatePreferencesRequest,
  type VerifyEmailOtpRequest,
} from '@bell2bite/contracts';

export type ClientErrorCode =
  | ErrorCode
  | 'NETWORK_ERROR'
  | 'TIMEOUT_ERROR'
  | 'CONTRACT_MISMATCH';

export interface ErrorDetail {
  field?: string;
  issue: string;
}

export class Bell2BiteApiError extends Error {
  public readonly statusCode: number;
  public readonly code: ClientErrorCode;
  public readonly requestId: string | null;
  public readonly details: ErrorDetail[];

  constructor(params: {
    statusCode: number;
    code: ClientErrorCode;
    message: string;
    requestId?: string | null;
    details?: ErrorDetail[];
  }) {
    super(params.message);
    this.name = 'Bell2BiteApiError';
    this.statusCode = params.statusCode;
    this.code = params.code;
    this.requestId = params.requestId ?? null;
    this.details = params.details ?? [];
  }
}

export interface ApiClientConfig {
  getBaseUrl: () => string;
  getAccessToken: () => Promise<string | null> | string | null;
  onUnauthorized?: (error: Bell2BiteApiError) => void | Promise<void>;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  clientTag?: string;
}

export interface MealWindowsParams {
  date?: string;
  safety_buffer_minutes?: number;
  day_start?: string;
  day_end?: string;
}

export interface DiscoveryParams {
  date?: string;
  window_id?: string;
  cuisine?: string;
  budget_band?: BudgetBand;
  area_id?: CampusZone;
}

export interface OpenTablesListParams {
  date?: string;
  from_at?: string;
  to_at?: string;
  cuisine?: string;
  budget_band?: BudgetBand;
  area_id?: CampusZone;
  radius_km?: number;
  min_seats?: number;
  include_full?: boolean;
  real_only?: boolean;
  limit?: number;
  offset?: number;
}

export interface CraveGraphInsightsParams {
  period?: string;
  cohort_key?: string;
  area_id?: CampusZone;
  cuisine?: string;
  budget_band?: BudgetBand;
  time_bucket?: TimeBucket;
  include_synthetic?: boolean;
  limit?: number;
  offset?: number;
}

const BlockListResponseSchema = z.object({
  items: z.array(BlockEntrySchema),
});

const HealthResponseSchema = z.object({
  status: z.string(),
  service: z.string().optional(),
  version: z.string().optional(),
  timestamp: z.string(),
});

const ReadyResponseSchema = z.object({
  status: z.string(),
  mode: z.string().optional(),
  checks: z.record(z.string(), z.string()),
  timestamp: z.string().optional(),
});

function buildRequestId(clientTag = 'cli'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${clientTag}_${Date.now().toString(36)}_${rand}`;
}

function buildQueryString(params: Record<string, unknown> | undefined): string {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function createBell2BiteClient(config: ApiClientConfig) {
  const fetchFn = config.fetchImpl ?? globalThis.fetch;
  const defaultTimeoutMs = config.timeoutMs ?? 12000;

  async function request<T>(opts: {
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    path: string;
    query?: Record<string, unknown>;
    body?: unknown;
    schema?: z.ZodType<T, z.ZodTypeDef, unknown>;
    auth?: boolean;
    timeoutMs?: number;
  }): Promise<T> {
    const baseUrl = config.getBaseUrl().replace(/\/+$/, '');
    const url = `${baseUrl}${opts.path}${buildQueryString(opts.query)}`;
    const requestId = buildRequestId(config.clientTag ?? 'b2b');
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Request-Id': requestId,
    };

    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    if (opts.auth !== false) {
      const token = await config.getAccessToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? defaultTimeoutMs);

    let response: Response;
    try {
      response = await fetchFn(url, {
        method: opts.method,
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      const isAbort = err instanceof Error && err.name === 'AbortError';
      throw new Bell2BiteApiError({
        statusCode: 0,
        code: isAbort ? 'TIMEOUT_ERROR' : 'NETWORK_ERROR',
        message: isAbort
          ? 'Request timed out. Check connection and try again.'
          : err instanceof Error
            ? err.message
            : 'Network request failed.',
        requestId,
      });
    } finally {
      clearTimeout(timer);
    }

    const respReqId = response.headers.get('x-request-id') ?? requestId;

    if (response.status === 204) {
      return undefined as T;
    }

    let rawJson: unknown = null;
    const text = await response.text();
    if (text.length > 0) {
      try {
        rawJson = JSON.parse(text);
      } catch {
        rawJson = null;
      }
    }

    if (!response.ok) {
      const parsedErr = ApiErrorResponseSchema.safeParse(rawJson);
      const apiError = parsedErr.success
        ? new Bell2BiteApiError({
            statusCode: response.status,
            code: parsedErr.data.error.code,
            message: parsedErr.data.error.message,
            requestId: parsedErr.data.error.request_id || respReqId,
            details: parsedErr.data.error.details,
          })
        : new Bell2BiteApiError({
            statusCode: response.status,
            code:
              response.status === 401
                ? 'UNAUTHENTICATED'
                : response.status === 403
                  ? 'FORBIDDEN'
                  : response.status === 404
                    ? 'NOT_FOUND'
                    : response.status === 409
                      ? 'CONFLICT'
                      : response.status === 429
                        ? 'RATE_LIMITED'
                        : 'INTERNAL_ERROR',
            message: `HTTP ${response.status} error from Core API.`,
            requestId: respReqId,
          });

      if (response.status === 401 && opts.auth !== false && config.onUnauthorized) {
        await config.onUnauthorized(apiError);
      }
      throw apiError;
    }

    if (!opts.schema) {
      return rawJson as T;
    }

    const parsed = opts.schema.safeParse(rawJson);
    if (!parsed.success) {
      throw new Bell2BiteApiError({
        statusCode: response.status,
        code: 'CONTRACT_MISMATCH',
        message: 'Server response did not match shared contract schema.',
        requestId: respReqId,
        details: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.') || undefined,
          issue: issue.message,
        })),
      });
    }

    return parsed.data;
  }

  return {
    health: {
      check: () =>
        request({
          method: 'GET',
          path: '/health',
          auth: false,
          schema: HealthResponseSchema,
          timeoutMs: 5000,
        }),
      ready: () =>
        request({
          method: 'GET',
          path: '/ready',
          auth: false,
          schema: ReadyResponseSchema,
          timeoutMs: 5000,
        }),
    },

    auth: {
      createDemoSession: (account: DemoAccountKey) => {
        const payload = DemoSessionRequestSchema.parse({ account });
        return request({
          method: 'POST',
          path: '/v1/auth/demo-session',
          body: payload,
          auth: false,
          schema: DemoSessionResponseSchema,
        });
      },
      register: (input: RegisterAccountRequest) => {
        const payload = RegisterAccountRequestSchema.parse(input);
        return request({
          method: 'POST',
          path: '/v1/auth/register',
          body: payload,
          auth: false,
          schema: RegisterAccountResponseSchema,
        });
      },
      resendOtp: (input: { email: string; purpose: 'signup_verify' | 'password_reset' | 'vendor_verify' }) => {
        const payload = ResendOtpRequestSchema.parse(input);
        return request({
          method: 'POST',
          path: '/v1/auth/resend-otp',
          body: payload,
          auth: false,
          schema: RegisterAccountResponseSchema,
        });
      },
      verifyEmailOtp: (input: VerifyEmailOtpRequest) => {
        const payload = VerifyEmailOtpRequestSchema.parse(input);
        return request({
          method: 'POST',
          path: '/v1/auth/verify-email',
          body: payload,
          auth: false,
          schema: AuthSessionResponseSchema,
        });
      },
      login: (input: LoginPasswordRequest) => {
        const payload = LoginPasswordRequestSchema.parse(input);
        return request({
          method: 'POST',
          path: '/v1/auth/login',
          body: payload,
          auth: false,
          schema: AuthSessionResponseSchema,
        });
      },
      forgotPassword: (input: ForgotPasswordRequest) => {
        const payload = ForgotPasswordRequestSchema.parse(input);
        return request({
          method: 'POST',
          path: '/v1/auth/forgot-password',
          body: payload,
          auth: false,
          schema: RegisterAccountResponseSchema,
        });
      },
      resetPassword: (input: ResetPasswordWithOtpRequest) => {
        const payload = ResetPasswordWithOtpRequestSchema.parse(input);
        return request({
          method: 'POST',
          path: '/v1/auth/reset-password',
          body: payload,
          auth: false,
          schema: AuthSessionResponseSchema,
        });
      },
      completeOnboarding: (input: CompleteOnboardingRequest) => {
        const payload = CompleteOnboardingRequestSchema.parse(input);
        return request({
          method: 'POST',
          path: '/v1/me/onboarding',
          body: payload,
          schema: MeResponseSchema,
        });
      },
    },

    orders: {
      listMine: () =>
        request({
          method: 'GET',
          path: '/v1/orders/me',
          schema: z.object({ items: z.array(CampusOrderSchema) }),
        }),
      place: (input: z.infer<typeof CreateCampusOrderRequestSchema>) => {
        const payload = CreateCampusOrderRequestSchema.parse(input);
        return request({
          method: 'POST',
          path: '/v1/orders',
          body: payload,
          schema: CampusOrderSchema,
        });
      },
    },

    me: {
      get: () =>
        request({
          method: 'GET',
          path: '/v1/me',
          schema: MeResponseSchema,
        }),
      updatePreferences: (input: UpdatePreferencesRequest) => {
        const payload = UpdatePreferencesRequestSchema.parse(input);
        return request({
          method: 'PUT',
          path: '/v1/me/preferences',
          body: payload,
          schema: MeResponseSchema,
        });
      },
      updateConsent: (input: UpdateConsentRequest) => {
        const payload = UpdateConsentRequestSchema.parse(input);
        return request({
          method: 'PATCH',
          path: '/v1/me/consent',
          body: payload,
          schema: MeResponseSchema,
        });
      },
      deleteAccount: () =>
        request({
          method: 'DELETE',
          path: '/v1/me',
          schema: DeleteAccountResponseSchema,
        }),
    },

    timetable: {
      get: () =>
        request({
          method: 'GET',
          path: '/v1/timetable',
          schema: TimetableResponseSchema,
        }),
      update: (input: PutTimetableRequest) => {
        const payload = PutTimetableRequestSchema.parse(input);
        return request({
          method: 'PUT',
          path: '/v1/timetable',
          body: payload,
          schema: TimetableResponseSchema,
        });
      },
    },

    mealWindows: {
      get: (params?: MealWindowsParams) =>
        request({
          method: 'GET',
          path: '/v1/meal-windows',
          query: params as Record<string, unknown> | undefined,
          schema: MealWindowsResponseSchema,
        }),
    },

    discovery: {
      getRestaurants: (params?: DiscoveryParams) =>
        request({
          method: 'GET',
          path: '/v1/discovery/restaurants',
          query: params as Record<string, unknown> | undefined,
          schema: DiscoveryRestaurantsResponseSchema,
        }),
      getVenues: () =>
        request({
          method: 'GET',
          path: '/v1/venues',
          auth: false,
          schema: z.object({
            items: z.array(
              z.object({
                venue: VendorVenueSchema,
                menu_items: z.array(VendorMenuItemSchema),
              })
            ),
          }),
        }),
    },

    assistant: {
      interpret: (input: AssistantInterpretRequest) => {
        const payload = AssistantInterpretRequestSchema.parse(input);
        return request({
          method: 'POST',
          path: '/v1/assistant/interpret',
          body: payload,
          schema: AssistantInterpretResponseSchema,
        });
      },
    },

    openTables: {
      list: (params?: OpenTablesListParams) =>
        request({
          method: 'GET',
          path: '/v1/open-tables',
          query: params as Record<string, unknown> | undefined,
          schema: OpenTableListResponseSchema,
        }),
      get: (id: string) =>
        request({
          method: 'GET',
          path: `/v1/open-tables/${encodeURIComponent(id)}`,
          schema: OpenTableDetailSchema,
        }),
      create: (input: CreateOpenTableRequest) => {
        const payload = CreateOpenTableRequestSchema.parse(input);
        return request({
          method: 'POST',
          path: '/v1/open-tables',
          body: payload,
          schema: OpenTableDetailSchema,
        });
      },
      cancel: (id: string) =>
        request({
          method: 'POST',
          path: `/v1/open-tables/${encodeURIComponent(id)}/cancel`,
          schema: OpenTableDetailSchema,
        }),
      requestJoin: (tableId: string, note?: string | null) => {
        const payload = CreateJoinRequestSchema.parse({ note: note ?? null });
        return request({
          method: 'POST',
          path: `/v1/open-tables/${encodeURIComponent(tableId)}/requests`,
          body: payload,
          schema: JoinRequestSchema,
        });
      },
      decideJoinRequest: (
        tableId: string,
        requestId: string,
        decision: JoinRequestDecision
      ) => {
        const payload = DecideJoinRequestSchema.parse({ decision });
        return request({
          method: 'PATCH',
          path: `/v1/open-tables/${encodeURIComponent(tableId)}/requests/${encodeURIComponent(requestId)}`,
          body: payload,
          schema: JoinRequestSchema,
        });
      },
    },

    moderation: {
      listBlocks: () =>
        request({
          method: 'GET',
          path: '/v1/moderation/blocks',
          schema: BlockListResponseSchema,
        }),
      blockUser: (blockedUserId: string) => {
        const payload = CreateBlockRequestSchema.parse({
          blocked_user_id: blockedUserId,
        });
        return request({
          method: 'POST',
          path: '/v1/moderation/blocks',
          body: payload,
          schema: BlockEntrySchema,
        });
      },
      unblockUser: (blockedUserId: string) =>
        request<void>({
          method: 'DELETE',
          path: `/v1/moderation/blocks/${encodeURIComponent(blockedUserId)}`,
        }),
      createReport: (input: {
        target_type: ReportTargetType;
        target_id: string;
        reason_code: ReportReasonCode;
        details?: string | null;
      }) => {
        const payload = CreateReportRequestSchema.parse(input);
        return request({
          method: 'POST',
          path: '/v1/moderation/reports',
          body: payload,
          schema: AbuseReportResponseSchema,
        });
      },
    },

    cravegraph: {
      recordEvent: (input: FoodInteractionEventInput) => {
        const payload = FoodInteractionEventInputSchema.parse(input);
        return request({
          method: 'POST',
          path: '/v1/events',
          body: payload,
          schema: EventIngestResponseSchema,
        });
      },
      getInsights: (params?: CraveGraphInsightsParams) =>
        request({
          method: 'GET',
          path: '/v1/cravegraph/insights',
          query: params as Record<string, unknown> | undefined,
          schema: CraveGraphInsightsResponseSchema,
        }),
    },

    vendor: {
      dashboard: () =>
        request({
          method: 'GET',
          path: '/v1/vendor/dashboard',
          schema: VendorDashboardResponseSchema,
        }),
      upsertVenue: (input: z.infer<typeof UpsertVendorVenueRequestSchema>) => {
        const payload = UpsertVendorVenueRequestSchema.parse(input);
        return request({
          method: 'PUT',
          path: '/v1/vendor/venue',
          body: payload,
          schema: VendorVenueSchema,
        });
      },
      createMenuItem: (input: z.infer<typeof UpsertVendorMenuItemRequestSchema>) => {
        const payload = UpsertVendorMenuItemRequestSchema.parse(input);
        return request({
          method: 'POST',
          path: '/v1/vendor/menu-items',
          body: payload,
          schema: VendorMenuItemSchema,
        });
      },
      updateMenuItem: (
        itemId: string,
        input: Partial<z.infer<typeof UpsertVendorMenuItemRequestSchema>>
      ) =>
        request({
          method: 'PATCH',
          path: `/v1/vendor/menu-items/${encodeURIComponent(itemId)}`,
          body: input,
          schema: VendorMenuItemSchema,
        }),
      deleteMenuItem: (itemId: string) =>
        request<void>({
          method: 'DELETE',
          path: `/v1/vendor/menu-items/${encodeURIComponent(itemId)}`,
        }),
      updateOrderStatus: (
        orderId: string,
        input: z.infer<typeof UpdateCampusOrderStatusRequestSchema>
      ) => {
        const payload = UpdateCampusOrderStatusRequestSchema.parse(input);
        return request({
          method: 'PATCH',
          path: `/v1/vendor/orders/${encodeURIComponent(orderId)}`,
          body: payload,
          schema: CampusOrderSchema,
        });
      },
      inviteStaff: (input: z.infer<typeof InviteVendorStaffRequestSchema>) => {
        const payload = InviteVendorStaffRequestSchema.parse(input);
        return request({
          method: 'POST',
          path: '/v1/vendor/staff',
          body: payload,
          schema: VendorStaffMemberSchema,
        });
      },
      removeStaff: (staffId: string) =>
        request<void>({
          method: 'DELETE',
          path: `/v1/vendor/staff/${encodeURIComponent(staffId)}`,
        }),
      decideTableReservation: (
        tableId: string,
        input: z.infer<typeof PartnerTableReservationDecisionRequestSchema>
      ) => {
        const payload = PartnerTableReservationDecisionRequestSchema.parse(input);
        return request({
          method: 'POST',
          path: `/v1/vendor/reservations/${encodeURIComponent(tableId)}/decision`,
          body: payload,
          schema: OpenTablePublicSummarySchema,
        });
      },
    },

    places: {
      search: (q: string, coords?: { lat: number; lng: number }) =>
        request({
          method: 'GET',
          path: '/v1/places/search',
          query: { q, ...(coords ?? {}) },
          schema: z.object({ items: z.array(PlaceSearchCandidateSchema) }),
        }),
      reverse: (lat: number, lng: number) =>
        request({
          method: 'GET',
          path: '/v1/places/reverse',
          query: { lat, lng },
          schema: z.object({ item: PlaceSearchCandidateSchema.nullable() }),
        }),
    },

    colleges: {
      resolve: (input: z.infer<typeof ResolveCollegeRequestSchema>) => {
        const payload = ResolveCollegeRequestSchema.parse(input);
        return request({
          method: 'POST',
          path: '/v1/colleges/resolve',
          body: payload,
          schema: CollegeSummarySchema,
        });
      },
      listSpots: (collegeId: string) =>
        request({
          method: 'GET',
          path: `/v1/colleges/${encodeURIComponent(collegeId)}/spots`,
          schema: z.object({ items: z.array(CampusSpotSchema) }),
        }),
      addSpot: (collegeId: string, input: z.infer<typeof CreateCampusSpotRequestSchema>) => {
        const payload = CreateCampusSpotRequestSchema.parse(input);
        return request({
          method: 'POST',
          path: `/v1/colleges/${encodeURIComponent(collegeId)}/spots`,
          body: payload,
          schema: CampusSpotSchema,
        });
      },
      deleteSpot: (collegeId: string, spotId: string) =>
        request<void>({
          method: 'DELETE',
          path: `/v1/colleges/${encodeURIComponent(collegeId)}/spots/${encodeURIComponent(spotId)}`,
        }),
    },

    notifications: {
      list: () =>
        request({
          method: 'GET',
          path: '/v1/notifications',
          schema: NotificationsListResponseSchema,
        }),
      markRead: (notificationId: string) =>
        request<{ ok: boolean }>({
          method: 'POST',
          path: `/v1/notifications/${encodeURIComponent(notificationId)}/read`,
          schema: z.object({ ok: z.boolean() }),
        }),
      markAllRead: () =>
        request<{ ok: boolean }>({
          method: 'POST',
          path: '/v1/notifications/read-all',
          schema: z.object({ ok: z.boolean() }),
        }),
    },

    swiggyMcp: {
      getStatus: () =>
        request({
          method: 'GET',
          path: '/v1/swiggy-mcp/status',
          schema: SwiggyMcpConnectionStatusSchema,
        }),
      startOAuth: (input: z.infer<typeof StartSwiggyOAuthRequestSchema>) => {
        const payload = StartSwiggyOAuthRequestSchema.parse(input);
        return request({
          method: 'POST',
          path: '/v1/swiggy-mcp/oauth/start',
          body: payload,
          schema: StartSwiggyOAuthResponseSchema,
        });
      },
      disconnect: () =>
        request<{ ok: boolean }>({
          method: 'DELETE',
          path: '/v1/swiggy-mcp/connection',
          schema: z.object({ ok: z.boolean() }),
        }),
    },

    telemetry: {
      reportClientMetric: (input: z.infer<typeof ClientMetricIngestRequestSchema>) => {
        const payload = ClientMetricIngestRequestSchema.parse(input);
        return request<{ accepted: boolean }>({
          method: 'POST',
          path: '/v1/telemetry/web-vitals',
          auth: false,
          body: payload,
          schema: z.object({ accepted: z.boolean() }),
        });
      },
    },
  };
}

export type Bell2BiteClient = ReturnType<typeof createBell2BiteClient>;
