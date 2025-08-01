const API_BASE_URL = "http://localhost:5000";

export class ApiService {
  private static async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${API_BASE_URL}${endpoint}`;

    const response = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
      ...options,
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.status} ${response.statusText}`);
    }

    return response.json();
  }

  static async getHealth() {
    return this.request<{
      status: string;
      timestamp: string;
      uptime: number;
    }>("/api/health");
  }

  static async getServerInfo() {
    return this.request<{
      message: string;
      version: string;
      status: string;
    }>("/");
  }
}
