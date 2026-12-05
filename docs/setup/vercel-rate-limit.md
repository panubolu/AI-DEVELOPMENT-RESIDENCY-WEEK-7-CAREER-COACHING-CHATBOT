# Set up the chat rate limit in Vercel (B4, ADR-0012)

Do this once the app is deployed to Vercel (backlog G1). It takes about 5 minutes, and Preeti does it in her own Vercel account. If the Vercel project is ever recreated, do it again.

## Add the rule

1. Open the project in the Vercel dashboard and choose **Firewall**.
2. Choose **Configure** (top right), then **+ New Rule**.
3. **Name:** `Chat rate limit`. **Description:** `NFR-S6: 10 chat requests per IP per 10 minutes (ADR-0012)`.
4. **If:** choose **Request Path**, then **Equals**, and type `/api/chat`.
5. **Then:** choose **Rate Limit**.
   - **Rate limit algorithm:** Fixed Window
   - **Time Window:** 10 minutes (600 seconds)
   - **Request Limit:** 10
   - **Keys:** IP
   - **Then (action):** keep **Too Many Requests (429)**
6. Choose **Save Rule**, then **Review Changes**, then **Publish**.

Tip: to watch first without blocking anyone, set the action to **Log** for a day, look at the Firewall traffic, then switch it to 429.

## Check that it works

From PowerShell, send 11 requests in a row to the deployed app. The first 10 should answer 200 and the 11th should answer 429. This uses "Find careers that fit me", which makes no AI call, so the test costs nothing.

The site is locked (ADR-0015), so the check first opens your shareable link to get its access cookie (`-SessionVariable` keeps the cookie for the next requests). Replace both addresses with yours; the share link is the one from [vercel-deploy.md](vercel-deploy.md) step 4.

```powershell
$share = "https://YOUR-APP.vercel.app/?_vercel_share=YOUR-TOKEN"; $url = "https://YOUR-APP.vercel.app/api/chat"; Invoke-WebRequest -Uri $share -SessionVariable s -UseBasicParsing | Out-Null; 1..11 | ForEach-Object { try { (Invoke-WebRequest -Uri $url -WebSession $s -Method Post -ContentType "application/json" -Body '{"journey":"fit","interests":["Social"]}' -UseBasicParsing).StatusCode } catch { $_.Exception.Response.StatusCode.value__ } }
```

If every answer is 401, the access cookie wasn't set: open the share link in a browser to check it works, then try again.

Then wait 10 minutes and confirm a request works again.
