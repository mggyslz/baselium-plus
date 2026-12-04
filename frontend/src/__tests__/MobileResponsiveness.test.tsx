import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { api } from "../shared/api/client";

const caregiverSession = {
  token: "caregiver-token",
  account_id: 2,
  user_id: 5,
  email: "caregiver@test.com",
  role: "caregiver" as const,
  full_name: "Caregiver Test",
};

const adminSession = {
  token: "admin-token",
  account_id: 1,
  user_id: 1,
  email: "admin@test.com",
  role: "admin" as const,
  full_name: "Admin Test",
};

let currentSession: any = caregiverSession;

vi.mock("../features/auth/auth.context", () => ({
  useAuth: () => ({ session: currentSession, login: vi.fn(), logout: vi.fn() }),
}));

class FakeWebSocket {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(_url: string) {}
  close() {}
}

import CaregiverDashboard from "../features/caregiver/pages/CaregiverDashboardPage";
import AdminDashboard from "../features/admin/pages/AdminDashboardPage";
import ElderCheckin from "../features/elder/pages/ElderCheckinPage";
import Login from "../features/auth/pages/LoginPage";
import Signup from "../features/auth/pages/SignupPage";

describe("Mobile navigation, responsive tables, and accessible dialogs", () => {
  beforeEach(() => {
    vi.stubGlobal("WebSocket", FakeWebSocket);
    vi.spyOn(api, "triage").mockResolvedValue([
      {
        user_id: 11,
        full_name: "Ana Rivera",
        last_checkin: "2026-08-30T10:00:00Z",
        open_anomaly_count: 1,
        highest_open_severity: "high",
      },
    ]);
    vi.spyOn(api, "notifications").mockResolvedValue([]);
    vi.spyOn(api, "wsTicket").mockResolvedValue({ ticket: "test-ws-ticket" });
    vi.spyOn(api, "paginatedElders").mockResolvedValue({
      elders: [],
      total: 0,
      page: 1,
      limit: 6,
      total_pages: 1,
    });
    vi.spyOn(api, "checkinHistory").mockResolvedValue([]);
    vi.spyOn(api, "adminOverview").mockResolvedValue({
      elder: 1,
      caregiver: 1,
      family: 0,
      assignments: 1,
      open_alerts: 0,
    });
    vi.spyOn(api, "adminAccounts").mockResolvedValue([
      {
        account_id: 10,
        email: "elder1@test.com",
        Role: "elder",
        active: true,
        full_name: "Ana Rivera",
      },
    ]);
    vi.spyOn(api, "adminAuditLogs").mockResolvedValue([]);
    vi.spyOn(api, "adminElders").mockResolvedValue([
      {
        user_id: 11,
        full_name: "Ana Rivera",
        last_checkin: "2026-08-30T10:00:00Z",
        checkins_last_7_days: 5,
        total_checkins: 20,
        open_alert_count: 0,
        caregivers: [{ caregiver_id: 2, full_name: "Caregiver Test" }],
      },
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("opens and dismisses the Caregiver mobile drawer via toggle, close button, and Escape", async () => {
    currentSession = caregiverSession;
    render(
      <MemoryRouter>
        <CaregiverDashboard />
      </MemoryRouter>
    );

    const toggle = screen.getByRole("button", { name: "Toggle Navigation" });
    const sidebar = document.getElementById("caregiver-sidebar");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(sidebar).not.toHaveClass("open");

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(sidebar).toHaveClass("open");

    await userEvent.keyboard("{Escape}");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(sidebar).not.toHaveClass("open");

    await userEvent.click(toggle);
    expect(sidebar).toHaveClass("open");
    await userEvent.click(screen.getByRole("button", { name: "Close navigation menu" }));
    expect(sidebar).not.toHaveClass("open");
  });

  it("renders responsive stacked card metadata and keyboard scroll region for Caregiver Priority List", async () => {
    currentSession = caregiverSession;
    render(
      <MemoryRouter>
        <CaregiverDashboard />
      </MemoryRouter>
    );

    await userEvent.click(screen.getByRole("button", { name: /Priority List/i }));
    const region = await screen.findByRole("region", { name: "Assigned seniors priority list" });
    expect(region).toHaveAttribute("tabindex", "0");
    expect(region).toHaveClass("responsive-cards");

    const nameCell = (await screen.findAllByText("Ana Rivera"))
      .map((el) => el.closest("td"))
      .find(Boolean);
    expect(nameCell).toHaveAttribute("data-label", "Senior");
  });

  it("opens and closes Admin mobile drawer and Reset Password modal via Escape", async () => {
    currentSession = adminSession;
    render(
      <MemoryRouter>
        <AdminDashboard />
      </MemoryRouter>
    );

    const toggle = screen.getByRole("button", { name: "Toggle Navigation" });
    await userEvent.click(toggle);
    expect(document.getElementById("admin-sidebar")).toHaveClass("open");
    await userEvent.keyboard("{Escape}");
    expect(document.getElementById("admin-sidebar")).not.toHaveClass("open");

    await userEvent.click(screen.getByRole("tab", { name: /Accounts & Assign/i }));
    const accountsRegion = await screen.findByRole("region", { name: "Platform accounts" });
    expect(accountsRegion).toHaveClass("responsive-cards");

    await userEvent.click(screen.getByRole("button", { name: /Reset Password/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens and closes Elder Recent Check-ins and Smartwatch popups on Escape", async () => {
    currentSession = {
      ...caregiverSession,
      role: "elder",
      full_name: "Ana Rivera",
    };
    render(<ElderCheckin />);

    await userEvent.click(screen.getByRole("button", { name: /Your recent check-ins/i }));
    expect(screen.getByRole("dialog", { name: /Your recent check-ins/i })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: /Your recent check-ins/i })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Preview Watch/i }));
    expect(screen.getByRole("dialog", { name: "Smartwatch Concept Preview" })).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Smartwatch Concept Preview" })).not.toBeInTheDocument();
  });

  it("renders accessible Login and Signup forms with proper autofill attributes and interactions", async () => {
    const { unmount } = render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    const emailInput = screen.getByLabelText("Email address");
    const passwordInput = screen.getByLabelText("Password");
    expect(emailInput).toHaveAttribute("autocomplete", "username");
    expect(passwordInput).toHaveAttribute("autocomplete", "current-password");

    await userEvent.click(screen.getByRole("button", { name: "Caregiver" }));
    expect(emailInput).toHaveValue("caregiver1@test.com");
    expect(screen.getByText("Caregiver selected")).toBeInTheDocument();

    const eyeBtn = screen.getByRole("button", { name: "Show password" });
    await userEvent.click(eyeBtn);
    expect(passwordInput).toHaveAttribute("type", "text");
    expect(eyeBtn).toHaveAttribute("aria-pressed", "true");

    unmount();

    render(
      <MemoryRouter>
        <Signup />
      </MemoryRouter>
    );

    expect(screen.getByLabelText("Full name")).toHaveAttribute("autocomplete", "name");
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "new-password");
    expect(screen.queryByLabelText(/Relationship to senior/i)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: /Caregiver/i }));
    expect(screen.getByLabelText(/Relationship to senior/i)).toBeInTheDocument();
  });
});
