-- Itinerary: the place name and its Google Maps link become separate fields.
--
-- `location` used to hold either a name or a pasted Maps URL, which meant you
-- could never have both — pasting the link lost the readable name, and the
-- button ended up labelled "maps.app.goo.gl".
--
-- Now `location` is the name and `map_url` is the link. Either alone is
-- enough: with no link, the name is searched on Google Maps.

alter table itinerary_items
  add column if not exists map_url text;

-- Move links that were stored in `location` under the old rule into their own
-- column. Only rows that actually look like a URL are touched, and each is
-- moved once — afterwards its `location` is null, so re-running matches
-- nothing. Anchored to http/https so a "javascript:" string is left alone
-- rather than being promoted into a field the UI treats as a link.
update itinerary_items
   set map_url = location,
       location = null
 where map_url is null
   and location ~* '^https?://';
