const LINEAR_GRAPHQL = 'https://api.linear.app/graphql';

async function linearRequest(apiKey, query, variables = {}) {
  const resp = await fetch(LINEAR_GRAPHQL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: apiKey
    },
    body: JSON.stringify({ query, variables })
  });

  const data = await resp.json();
  if (!resp.ok || data.errors) {
    throw new Error(`Linear API error: ${JSON.stringify(data.errors || data)}`);
  }
  return data.data;
}

export async function getWorkflowStates(apiKey, teamId) {
  const query = `
    query TeamStates($teamId: String!) {
      team(id: $teamId) {
        states {
          nodes {
            id
            name
            type
          }
        }
      }
    }
  `;

  const data = await linearRequest(apiKey, query, { teamId });
  return data?.team?.states?.nodes || [];
}

export async function markIssueDone(apiKey, issueId, stateId) {
  const mutation = `
    mutation IssueDone($id: String!, $stateId: String!) {
      issueUpdate(id: $id, input: { stateId: $stateId }) {
        success
      }
    }
  `;

  const data = await linearRequest(apiKey, mutation, { id: issueId, stateId });
  return Boolean(data?.issueUpdate?.success);
}

export async function listAssignedOpenIssues(apiKey, first = 50) {
  const query = `
    query AssignedIssues($first: Int!) {
      viewer {
        id
        name
        assignedIssues(first: $first) {
          nodes {
            id
            identifier
            title
            url
            priority
            priorityLabel
            updatedAt
            createdAt
            assignee {
              id
              name
              email
            }
            team {
              id
              name
            }
            state {
              id
              name
              type
            }
          }
        }
      }
    }
  `;

  const data = await linearRequest(apiKey, query, { first });
  const issues = data?.viewer?.assignedIssues?.nodes || [];

  // Keep only active issues; completed/canceled should not trigger work.
  return issues.filter((issue) => {
    const t = String(issue?.state?.type || '').toLowerCase();
    return t !== 'completed' && t !== 'canceled';
  });
}
