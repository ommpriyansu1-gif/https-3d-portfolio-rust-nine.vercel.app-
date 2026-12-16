const allowedFields = new Set(["name", "email", "message", "website"]);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const domainPattern = /^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/;

function respond(req, res, status, payload) {
  const acceptsHtml = String(req.headers.accept || "").includes("text/html");
  if (acceptsHtml) {
    res.writeHead(303, {
      Location: `/?contact=${payload.ok ? "sent" : "error"}#contact`,
      "Cache-Control": "no-store",
    });
    return res.end();
  }

  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.end(JSON.stringify(payload));
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return respond(req, res, 405, { ok: false, error: "Use the contact form to send a message." });
  }

  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return respond(req, res, 400, { ok: false, error: "Please check the form and try again." });
  }

  if (Object.keys(body).some((field) => !allowedFields.has(field))) {
    return respond(req, res, 400, { ok: false, error: "Please check the form and try again." });
  }

  const name = typeof body.name === "string" ? body.name.replace(/[\r\n\t]+/g, " ").trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const message = typeof body.message === "string" ? body.message.replace(/\r\n?/g, "\n").trim() : "";
  const website = typeof body.website === "string" ? body.website.trim() : "";

  if (website) {
    return respond(req, res, 200, { ok: true, message: "Thanks for reaching out. I’ll be in touch soon." });
  }

  if (name.length < 1 || name.length > 80 || !emailPattern.test(email) || email.length > 254 || message.length < 10 || message.length > 3000) {
    return respond(req, res, 400, { ok: false, error: "Please check your name, email, and message, then try again." });
  }

  const apiKey = typeof process.env.RESEND_API_KEY === "string" ? process.env.RESEND_API_KEY.trim() : "";
  const emailDomain = typeof process.env.RESEND_EMAIL_DOMAIN === "string" ? process.env.RESEND_EMAIL_DOMAIN.trim() : "";
  if (!apiKey || !emailDomain || !domainPattern.test(emailDomain)) {
    return respond(req, res, 503, { ok: false, error: "The contact form is temporarily unavailable. Please email me directly." });
  }

  try {
    const resendResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `Portfolio contact <portfolio@${emailDomain}>`,
        to: ["ommpriyansu1@gmail.com"],
        reply_to: email,
        subject: "New portfolio inquiry",
        text: `Name: ${name}\nEmail: ${email}\n\n${message}`,
      }),
    });

    if (!resendResponse.ok) {
      console.error("[contact] Resend request failed with status", resendResponse.status);
      return respond(req, res, 502, { ok: false, error: "Your message couldn’t be sent right now. Please try again or email me directly." });
    }

    return respond(req, res, 200, { ok: true, message: "Thanks for reaching out. I’ll be in touch soon." });
  } catch {
    console.error("[contact] Email delivery request failed");
    return respond(req, res, 502, { ok: false, error: "Your message couldn’t be sent right now. Please try again or email me directly." });
  }
};
