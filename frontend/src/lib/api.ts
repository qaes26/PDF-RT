import type {
  AdminCleanupResponse,
  AdminStatsResponse,
  CapabilitiesResponse,
  ContactPayload,
  ContactResponse,
  ImageInspectResponse,
  JobStatusResponse,
  PdfInspectResponse,
} from "./types";

export function getApiBase(): string {
  const envUrl = process.env.NEXT_PUBLIC_API_URL;
  if (envUrl !== undefined && envUrl.trim() !== "") {
    const trimmed = envUrl.trim().replace(/\/+$/, "");
    if (trimmed === "/api") return "";
    return trimmed;
  }
  if (typeof window !== "undefined") {
    const port = window.location.port;
    if (port === "3000" || port === "3001") {
      return `${window.location.protocol}//${window.location.hostname}:8000`;
    }
    return "";
  }
  return (
    process.env.BACKEND_INTERNAL_URL?.replace(/\/+$/, "") ||
    "http://127.0.0.1:8000"
  );
}

export function resolveApiUrl(path: string): string {
  if (!path) return "";
  if (
    path.startsWith("http://") ||
    path.startsWith("https://") ||
    path.startsWith("data:") ||
    path.startsWith("blob:")
  ) {
    return path;
  }
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${getApiBase()}${normalized}`;
}

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.status = status;
    this.detail = detail;
  }
}

async function parseErrorResponse(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
    if (typeof data?.message === "string") return data.message;
    if (typeof data?.error === "string") return data.error;
    return JSON.stringify(data);
  } catch {
    try {
      const txt = await res.text();
      return txt || `HTTP ${res.status}`;
    } catch {
      return `HTTP ${res.status}`;
    }
  }
}

async function apiFetch<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(resolveApiUrl(path), {
    ...init,
    headers: {
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    const detail = await parseErrorResponse(res);
    throw new ApiError(res.status, detail);
  }
  return (await res.json()) as T;
}

export async function checkHealth(): Promise<{ status: string }> {
  return apiFetch<{ status: string }>("/api/health", { cache: "no-store" });
}

export async function fetchCapabilities(): Promise<CapabilitiesResponse> {
  return apiFetch<CapabilitiesResponse>("/api/capabilities", {
    cache: "no-store",
  });
}

export async function inspectPdf(
  file: File,
  password?: string,
  signal?: AbortSignal
): Promise<PdfInspectResponse> {
  const form = new FormData();
  form.append("file", file);
  if (password) {
    form.append("password", password);
  }
  return apiFetch<PdfInspectResponse>("/api/pdf/inspect", {
    method: "POST",
    body: form,
    signal,
  });
}

export async function inspectImage(
  file: File,
  signal?: AbortSignal
): Promise<ImageInspectResponse> {
  const form = new FormData();
  form.append("file", file);
  return apiFetch<ImageInspectResponse>("/api/image/inspect", {
    method: "POST",
    body: form,
    signal,
  });
}

export interface UploadJobHandle {
  promise: Promise<JobStatusResponse>;
  abort: () => void;
}

export function startJobUpload(
  toolId: string,
  files: File[],
  options: Record<string, unknown>,
  onUploadProgress?: (percent: number) => void
): UploadJobHandle {
  const xhr = new XMLHttpRequest();

  const promise = new Promise<JobStatusResponse>((resolve, reject) => {
    const form = new FormData();
    for (const file of files) {
      form.append("files", file);
    }
    form.append("options", JSON.stringify(options || {}));

    xhr.open("POST", resolveApiUrl(`/api/jobs/${encodeURIComponent(toolId)}`), true);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onUploadProgress) {
        const pct = Math.min(100, Math.round((evt.loaded / evt.total) * 100));
        onUploadProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText) as JobStatusResponse;
          resolve(parsed);
        } catch {
          reject(new ApiError(xhr.status, "Invalid JSON response from server"));
        }
      } else {
        let detail = `HTTP ${xhr.status}`;
        try {
          const errJson = JSON.parse(xhr.responseText);
          detail = errJson?.detail || errJson?.message || errJson?.error || detail;
        } catch {
          if (xhr.responseText) detail = xhr.responseText;
        }
        reject(new ApiError(xhr.status, detail));
      }
    };

    xhr.onerror = () => {
      reject(new ApiError(0, "Network error while uploading files"));
    };

    xhr.onabort = () => {
      reject(new ApiError(499, "Upload cancelled by user"));
    };

    xhr.send(form);
  });

  return {
    promise,
    abort: () => xhr.abort(),
  };
}

export async function getJobStatus(
  jobId: string,
  signal?: AbortSignal
): Promise<JobStatusResponse> {
  return apiFetch<JobStatusResponse>(
    `/api/jobs/${encodeURIComponent(jobId)}`,
    { method: "GET", cache: "no-store", signal }
  );
}

export async function cancelJob(jobId: string): Promise<JobStatusResponse> {
  return apiFetch<JobStatusResponse>(
    `/api/jobs/${encodeURIComponent(jobId)}/cancel`,
    { method: "POST" }
  );
}

export async function pollJobUntilDone(
  jobId: string,
  onUpdate: (job: JobStatusResponse) => void,
  signal?: AbortSignal,
  intervalMs = 350
): Promise<JobStatusResponse> {
  while (true) {
    if (signal?.aborted) {
      throw new ApiError(499, "Polling aborted");
    }
    const job = await getJobStatus(jobId, signal);
    onUpdate(job);
    if (
      job.status === "completed" ||
      job.status === "failed" ||
      job.status === "cancelled"
    ) {
      return job;
    }
    await new Promise<void>((res, rej) => {
      const timer = setTimeout(res, intervalMs);
      if (signal) {
        const onAbort = () => {
          clearTimeout(timer);
          rej(new ApiError(499, "Polling aborted"));
        };
        signal.addEventListener("abort", onAbort, { once: true });
      }
    });
  }
}

export async function fetchAdminStats(): Promise<AdminStatsResponse> {
  return apiFetch<AdminStatsResponse>("/api/admin/stats", {
    cache: "no-store",
  });
}

export async function triggerAdminCleanup(
  expiredOnly = false
): Promise<AdminCleanupResponse> {
  const qs = expiredOnly ? "?expired_only=true" : "";
  return apiFetch<AdminCleanupResponse>(`/api/admin/cleanup${qs}`, {
    method: "POST",
  });
}

export async function submitContactForm(
  payload: ContactPayload
): Promise<ContactResponse> {
  return apiFetch<ContactResponse>("/api/contact", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}
