select z_store.snapshot();
select cron.schedule('zaina-nightly-snapshot','10 22 * * *','select z_store.snapshot()');
