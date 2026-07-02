
CREATE POLICY "Users can view own nota files" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'notas-fiscais' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can upload own nota files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'notas-fiscais' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can update own nota files" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'notas-fiscais' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can delete own nota files" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'notas-fiscais' AND auth.uid()::text = (storage.foldername(name))[1]);
