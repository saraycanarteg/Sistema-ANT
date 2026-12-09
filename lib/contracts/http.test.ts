import assert from "node:assert/strict";
import { test } from "node:test";
import { ipDe } from "./http";

test("ipDe ignora encabezados de IP cuando no se configura un proxy confiable", () => {
  const original = process.env.TRUSTED_PROXY;
  process.env.TRUSTED_PROXY = "0";
  try {
    const req = new Request("http://localhost", {
      headers: {
        "x-forwarded-for": "203.0.113.8",
        "x-real-ip": "203.0.113.9",
      },
    });
    assert.equal(ipDe(req), "127.0.0.1");
  } finally {
    if (original === undefined) delete process.env.TRUSTED_PROXY;
    else process.env.TRUSTED_PROXY = original;
  }
});

test("ipDe acepta solo una IP válida del proxy configurado", () => {
  const original = process.env.TRUSTED_PROXY;
  process.env.TRUSTED_PROXY = "1";
  try {
    const req = new Request("http://localhost", {
      headers: { "x-forwarded-for": "203.0.113.8, 10.0.0.1" },
    });
    assert.equal(ipDe(req), "203.0.113.8");

    const invalid = new Request("http://localhost", {
      headers: { "x-forwarded-for": "not-an-ip", "x-real-ip": "203.0.113.9" },
    });
    assert.equal(ipDe(invalid), "127.0.0.1");
  } finally {
    if (original === undefined) delete process.env.TRUSTED_PROXY;
    else process.env.TRUSTED_PROXY = original;
  }
});
