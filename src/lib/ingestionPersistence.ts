// An ingestion request was authorized earlier, but the project is now paused.
export class IngestionNotPersistedError extends Error {
  constructor() {
    super('Project paused during ingestion');
  }
}
