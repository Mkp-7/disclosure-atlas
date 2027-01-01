WITH pairs AS (
 SELECT *, lag(model) OVER timeline AS previous,
 lag(grade) OVER timeline AS prior_grade,lag(page) OVER timeline AS prior_page
 FROM observations WINDOW timeline AS (PARTITION BY family,topic ORDER BY published)
)
SELECT previous, model, topic, prior_grade, grade, prior_page, page,
 CASE WHEN grade = prior_grade THEN 'Stable grade' ELSE 'Check change' END AS change
 FROM pairs WHERE previous IS NOT NULL ORDER BY published, topic
