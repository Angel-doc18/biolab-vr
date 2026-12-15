-- GCE past papers kept as their printed pages (one image per page on the
-- server's disk, under PAST_DOCS/<paper id>/<n>.png). doc_pages holds the
-- size of each page, [[width, height], ...]; NULL for a paper made of questions.
ALTER TABLE past_papers ADD COLUMN doc_pages TEXT;
