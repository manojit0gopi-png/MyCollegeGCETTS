import { GoogleGenAI, Type } from '@google/genai';
import { COMPLAINT_CATEGORIES } from '../src/constants';
import type { AIAnalysis, Complaint, Department } from '../src/types';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add a valid Gemini API key in Settings > Secrets to run AI complaint triage.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function analyzeComplaintWithGemini(params: {
  title: string;
  description: string;
  buildingName: string;
  floor: string;
  room: string;
  currentCategory?: string;
  departments: Department[];
  activePublicComplaints: Complaint[];
}): Promise<AIAnalysis> {
  const ai = getGeminiClient();

  // Only expose non-sensitive, non-identifying active complaint metadata for duplicate detection
  const candidateSummaries = params.activePublicComplaints
    .filter((c) => !c.isSensitive && c.status !== 'Closed' && c.status !== 'Rejected')
    .slice(0, 25)
    .map((c) => ({
      id: c.id,
      title: c.title,
      category: c.category,
      buildingName: c.buildingName,
      floor: c.floor,
      room: c.room,
      status: c.status,
    }));

  const departmentNames = params.departments.map((d) => d.name);

  const prompt = `Analyze this sanitized campus complaint (no personal reporter data is included):
Title: ${params.title}
Description: ${params.description}
Location: ${params.buildingName}, ${params.floor}, ${params.room}
User Selected Category: ${params.currentCategory || 'Not specified'}

Available Campus Departments: ${departmentNames.join(', ')}
Allowed Categories: ${COMPLAINT_CATEGORIES.join(', ')}

Active non-sensitive campus complaints for duplicate checking:
${JSON.stringify(candidateSummaries, null, 2)}

Tasks:
1. Recommend the single best category from the Allowed Categories list.
2. Recommend priority (High, Medium, or Low) based on safety hazard, academic disruption, and urgency.
3. Recommend the single best department from Available Campus Departments.
4. Write a concise 1-2 sentence administrative summary.
5. Identify up to 3 potential duplicate complaint IDs from the active list if they describe the same physical issue in the same or adjacent location; otherwise return an empty array.
6. Set safetyFlag=true if the report involves ragging, harassment, physical danger, fire/electrical sparking, structural collapse, or urgent personal safety. Remember: serious safety, ragging, or harassment reports must NEVER be recommended for rejection.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are a careful university campus operations triage assistant. Provide structured JSON recommendations for human administrators to review. Never auto-reject serious, safety, ragging, or harassment complaints. Never invent complaint IDs that are not in the provided list.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          suggestedCategory: {
            type: Type.STRING,
            description: 'Must be one of the allowed categories.',
          },
          suggestedPriority: {
            type: Type.STRING,
            description: 'Must be High, Medium, or Low.',
          },
          suggestedDepartment: {
            type: Type.STRING,
            description: 'Must match one of the available department names.',
          },
          summary: {
            type: Type.STRING,
            description: 'Concise 1-2 sentence summary for administrators.',
          },
          potentialDuplicates: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                complaintId: { type: Type.STRING },
                title: { type: Type.STRING },
                reason: { type: Type.STRING },
              },
            },
          },
          safetyFlag: {
            type: Type.BOOLEAN,
          },
          safetyNote: {
            type: Type.STRING,
          },
        },
        required: [
          'suggestedCategory',
          'suggestedPriority',
          'suggestedDepartment',
          'summary',
          'potentialDuplicates',
          'safetyFlag',
        ],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText);

  const validCategory = COMPLAINT_CATEGORIES.includes(parsed.suggestedCategory)
    ? parsed.suggestedCategory
    : 'Other';
  const validPriority = ['High', 'Medium', 'Low'].includes(parsed.suggestedPriority)
    ? parsed.suggestedPriority
    : 'Medium';
  const validDepartment = departmentNames.includes(parsed.suggestedDepartment)
    ? parsed.suggestedDepartment
    : departmentNames[0] || 'Civil & Campus Infrastructure';

  const validIds = new Set(candidateSummaries.map((c) => c.id));
  const duplicates = Array.isArray(parsed.potentialDuplicates)
    ? parsed.potentialDuplicates
        .filter((d: any) => d && validIds.has(d.complaintId))
        .slice(0, 3)
        .map((d: any) => ({
          complaintId: String(d.complaintId),
          title: String(d.title || ''),
          reason: String(d.reason || 'Similar issue in nearby location'),
        }))
    : [];

  return {
    suggestedCategory: validCategory,
    suggestedPriority: validPriority,
    suggestedDepartment: validDepartment,
    summary: String(parsed.summary || params.title),
    potentialDuplicates: duplicates,
    safetyFlag: Boolean(
      parsed.safetyFlag ||
        validCategory === 'Ragging and Harassment' ||
        validCategory === 'Safety'
    ),
    safetyNote: parsed.safetyNote ? String(parsed.safetyNote) : undefined,
    analyzedAt: new Date().toISOString(),
    reviewedByAdmin: false,
  };
}
