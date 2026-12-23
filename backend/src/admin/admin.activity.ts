import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
type ActivityRow = { date:string; posts:bigint; discussions:bigint; stories:bigint; comments:bigint };

/** Counts currently retained content by its creation day, in the same Paris calendar
 * for all four models. SQL bounds are converted to UTC before filtering timestamp(3)
 * columns so midnight and daylight saving transitions stay correct.
 */
export async function aggregateActivity(db:PrismaService) {
  const rows=await db.$queryRaw<ActivityRow[]>(Prisma.sql`
    WITH dates AS (
      SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Paris')::date AS last_day
    ), bounds AS (
      SELECT last_day-13 AS first_day,last_day,
        (((last_day-13)::timestamp AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'UTC') AS utc_start,
        LEAST((((last_day+1)::timestamp AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'UTC'),CURRENT_TIMESTAMP AT TIME ZONE 'UTC') AS utc_end
      FROM dates
    ), days AS (
      SELECT generate_series(first_day::timestamp,last_day::timestamp,interval '1 day')::date AS day
      FROM bounds
    ), events AS (
      SELECT (p."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris')::date AS day,
        CASE WHEN p.space='REVUE' THEN 'posts' ELSE 'discussions' END AS kind
      FROM "Post" p CROSS JOIN bounds b WHERE p."createdAt">=b.utc_start AND p."createdAt"<b.utc_end
      UNION ALL
      SELECT (s."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris')::date,'stories'
      FROM "Story" s CROSS JOIN bounds b WHERE s."createdAt">=b.utc_start AND s."createdAt"<b.utc_end
      UNION ALL
      SELECT (c."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris')::date,'comments'
      FROM "Comment" c CROSS JOIN bounds b WHERE c."createdAt">=b.utc_start AND c."createdAt"<b.utc_end
      UNION ALL
      SELECT (c."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris')::date,'comments'
      FROM "StoryComment" c CROSS JOIN bounds b WHERE c."createdAt">=b.utc_start AND c."createdAt"<b.utc_end
    )
    SELECT to_char(d.day,'YYYY-MM-DD') AS date,
      count(*) FILTER(WHERE e.kind='posts') AS posts,
      count(*) FILTER(WHERE e.kind='discussions') AS discussions,
      count(*) FILTER(WHERE e.kind='stories') AS stories,
      count(*) FILTER(WHERE e.kind='comments') AS comments
    FROM days d LEFT JOIN events e ON d.day=e.day
    GROUP BY d.day ORDER BY d.day ASC
  `);
  const days=rows.map(({date,posts,discussions,stories,comments})=>({date,posts:Number(posts),discussions:Number(discussions),stories:Number(stories),comments:Number(comments)}));
  return {timezone:'Europe/Paris',from:days[0]?.date??'',to:days[days.length-1]?.date??'',days};
}
