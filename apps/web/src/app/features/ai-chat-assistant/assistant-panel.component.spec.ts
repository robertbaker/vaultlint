import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";

import { VaultAssistantService } from "../../core/vault-assistant.service";
import { AssistantLauncherComponent } from "./assistant-launcher.component";

describe("AssistantLauncherComponent", () => {
  it("toggles the chat panel open and closed via the FAB and Alt+A", () => {
    TestBed.configureTestingModule({
      imports: [AssistantLauncherComponent],
    });
    const fixture = TestBed.createComponent(AssistantLauncherComponent);
    const assistant = TestBed.inject(VaultAssistantService);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector("#vl-assistant-panel")).toBeNull();

    const fab = fixture.nativeElement.querySelector(
      "button[aria-controls='vl-assistant-panel']",
    ) as HTMLButtonElement;
    expect(fab).not.toBeNull();
    fab.click();
    fixture.detectChanges();

    expect(assistant.open()).toBe(true);
    expect(fixture.nativeElement.querySelector("#vl-assistant-panel")).not.toBeNull();

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "a", code: "KeyA", altKey: true }));
    fixture.detectChanges();
    expect(assistant.open()).toBe(false);
    expect(fixture.nativeElement.querySelector("#vl-assistant-panel")).toBeNull();
  });

  it("supports Alt+Arrow keyboard docking on the floating launcher", () => {
    TestBed.configureTestingModule({
      imports: [AssistantLauncherComponent],
    });
    const fixture = TestBed.createComponent(AssistantLauncherComponent);
    const assistant = TestBed.inject(VaultAssistantService);
    fixture.detectChanges();

    const fab = fixture.nativeElement.querySelector(
      "button[aria-controls='vl-assistant-panel']",
    ) as HTMLButtonElement;
    fab.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", altKey: true }));
    fixture.detectChanges();

    expect(assistant.prefs().fabDock?.edge).toBe("left");
  });
});
