-- SQLite JSON1. Bind :snapshot to data/browser.json, one row per document and topic.
-- Retain zero-hit questions, and keep withhold rows out of reciprocal-rank denominators.
WITH task AS (
 SELECT json_extract(value,'$[0]') AS model, json_extract(value,'$[1]') AS topic,
        json_extract(value,'$[2]') AS target, json_extract(value,'$[3]') AS hits
 FROM json_each(:snapshot)
), ranks AS (
 SELECT model,topic,target,json_array_length(hits) AS candidates,
        (SELECT min(key)+1 FROM json_each(hits) WHERE value=target) AS position
 FROM task
), grouped AS (
 SELECT 'model' AS dimension, model AS unit,* FROM ranks
 UNION ALL SELECT 'topic',CAST(topic AS TEXT),* FROM ranks
 UNION ALL SELECT 'overall','all',* FROM ranks
), scores AS (
 SELECT dimension,unit,count(target) AS targets,
        count(*) FILTER (WHERE position=1) AS first_hit,
        count(*) FILTER (WHERE position<=5) AS top_five,
        round(avg(CASE WHEN target IS NOT NULL THEN coalesce(1.0/position,0) END),4) AS mrr,
        count(*) FILTER (WHERE target IS NULL) AS withhold,
        count(*) FILTER (WHERE target IS NULL AND candidates>0) AS unwanted
 FROM grouped GROUP BY dimension,unit
)
SELECT *,dense_rank() OVER (PARTITION BY dimension ORDER BY mrr DESC) AS rank_in_group
FROM scores ORDER BY dimension,rank_in_group,unit;
