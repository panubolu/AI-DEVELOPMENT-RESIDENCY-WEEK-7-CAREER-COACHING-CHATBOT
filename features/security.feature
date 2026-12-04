@security
Feature: Security controls for the career knowledge base
  The shared index of @security scenarios (OWASP secure-coding skill).
  These are wired into CI as executable tests in backlog task G2.

  @owasp:database-security @usecase:read-only-knowledge-base
  Scenario: The public API role cannot change career data
    Given the knowledge-base tables have row level security enabled with a select-only policy
    When a request with the publishable key tries to insert, update or delete a row in "occupations"
    Then the database refuses the request
    And the row count of "occupations" is unchanged

  @owasp:database-security @usecase:read-only-knowledge-base
  Scenario: The public API role can read career data
    Given the knowledge base has been loaded
    When a request with the publishable key selects the occupation "29-1141.00"
    Then it receives the title "Registered Nurses"

  @owasp:secrets-management @usecase:no-committed-secret
  Scenario: No credential is committed to the repository
    Given the repository files tracked by git
    When they are scanned for OpenRouter keys, Postgres connection strings with passwords, and Supabase secret keys
    Then no match is found
    And ".env.local" is ignored by git

  @owasp:sql-injection-prevention @usecase:parameterized-load
  Scenario: Data values are sent as parameters, never joined into SQL
    Given an O*NET task statement containing "'); drop table public.tasks; --"
    When the loader inserts it
    Then the text is stored exactly as written
    And the "tasks" table still exists
