
CREATE POLICY "avarias_bucket_select" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'avarias' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "avarias_bucket_insert" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'avarias' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "avarias_bucket_update" ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'avarias' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "avarias_bucket_delete" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'avarias' AND (storage.foldername(name))[1] = auth.uid()::text);
