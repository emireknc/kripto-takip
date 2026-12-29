-- Calls the site every hour. Each call follows the journal's open trades; the
-- estimates are calculated once per four hours, other calls only retry a failed run. Run after the site has its secret key.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'scorecard',
  '2 * * * *',
  $$select net.http_post(url := 'https://kripto-takip-sable.vercel.app/api/scorecard/run', timeout_milliseconds := 280000)$$
);
