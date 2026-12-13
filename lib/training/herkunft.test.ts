import assert from "node:assert/strict";
import { test } from "node:test";
import { ermittleKanal, kanalAusHerkunft, linkSchluessel, normalisiereKanal } from "./herkunft";

/*
  Fälle aus der Produktion (Registrierungen 13.11.–13.12.2026): Telegram stand
  als „Sonstige“, TikTok-Links aus dem Instagram-Browser als Instagram.
*/
test("utm_source hat Vorrang vor dem Referrer", () => {
  assert.equal(ermittleKanal("tiktok", "https://l.instagram.com/"), "tiktok");
  assert.equal(ermittleKanal("youtube", "https://l.instagram.com/"), "youtube");
});

test("Telegram, WhatsApp, Facebook, E-Mail werden erkannt", () => {
  assert.equal(ermittleKanal("telegram", null), "telegram");
  assert.equal(ermittleKanal(null, "https://t.me/capitalcircle"), "telegram");
  assert.equal(ermittleKanal("whatsapp", null), "whatsapp");
  assert.equal(ermittleKanal(null, "https://wa.me/49151"), "whatsapp");
  assert.equal(ermittleKanal("fb", null), "facebook");
  assert.equal(ermittleKanal("newsletter", null), "email");
});

test("unbekannte Quelle: Referrer entscheidet, sonst Sonstige", () => {
  assert.equal(ermittleKanal("dm", "https://instagram.com/"), "instagram");
  assert.equal(ermittleKanal("dm", "https://my.manychat.com/x"), "instagram");
  assert.equal(ermittleKanal("dm", null), "sonstige");
});

test("Kürzel und eigene Platzhalter", () => {
  assert.equal(ermittleKanal("ig", null), "instagram");
  assert.equal(ermittleKanal("ig_story", null), "instagram");
  assert.equal(ermittleKanal("call-funnel", null), "direkt");
  assert.equal(ermittleKanal("termin-direkt", "https://www.google.com/"), "google");
  assert.equal(ermittleKanal(null, null), "direkt");
  // Unsere eigene Domain ist kein Kanal, aber auch nicht „direkt“ erkennbar.
  assert.equal(ermittleKanal(null, "https://capitalcircletrading.com/"), "sonstige");
});

test("gespeicherte Werte normalisieren", () => {
  assert.equal(normalisiereKanal("ig"), "instagram");
  assert.equal(normalisiereKanal("call-funnel"), "direkt");
  assert.equal(normalisiereKanal("instagram"), "instagram");
  assert.equal(normalisiereKanal(null), null);
  assert.equal(kanalAusHerkunft({ utm_source: "tiktok", referrer: "https://l.instagram.com/", kanal: "instagram" }), "tiktok");
  assert.equal(kanalAusHerkunft({ kanal: "youtube" }), "youtube");
});

test("Link-Schlüssel", () => {
  assert.equal(linkSchluessel({ utm_source: "Instagram", utm_medium: "social", utm_content: "link_in_bio" }), "instagram · social · – · link_in_bio");
  assert.equal(linkSchluessel({ utm_source: "call-funnel" }), "(ohne Link)");
  assert.equal(linkSchluessel({}), "(ohne Link)");
});
