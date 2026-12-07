<?php

declare(strict_types=1);

namespace BpKnowledgeTests\Services\Catalog;

use BpKnowledgeTests\Domain\Record\AnswerRecord;
use BpKnowledgeTests\Infrastructure\Repository\AnswerRepository;

final class AnswerCatalog
{
    public function __construct(private AnswerRepository $answers)
    {
    }

    public function find(int $id): ?AnswerRecord
    {
        return $this->answers->findById($id);
    }

    /**
     * @return list<AnswerRecord>
     */
    public function listForQuestion(int $questionId): array
    {
        return $this->answers->listByQuestionId($questionId);
    }

    /**
     * @return list<int>
     */
    public function listCorrectAnswerIdsForQuestion(int $questionId): array
    {
        return $this->answers->listCorrectAnswerIdsForQuestion($questionId);
    }

    public function maximumCorrectForTest(int $testId): int
    {
        return $this->answers->countCorrectForTest($testId);
    }

    /**
     * Sum of catalog correct options for the given questions (attempt snapshot scope).
     *
     * @param list<int> $questionIds
     */
    public function maximumCorrectForQuestions(array $questionIds): int
    {
        $total = 0;
        foreach ($questionIds as $questionId) {
            $total += count($this->listCorrectAnswerIdsForQuestion((int) $questionId));
        }

        return $total;
    }

    public function create(int $questionId, string $answerText, bool $isCorrect = false): int
    {
        return $this->answers->create($questionId, $answerText, $isCorrect);
    }

    public function update(int $answerId, string $answerText): bool
    {
        return $this->answers->update($answerId, $answerText);
    }

    public function setIsCorrect(int $answerId, bool $isCorrect): bool
    {
        return $this->answers->setIsCorrect($answerId, $isCorrect);
    }

    /**
     * @param list<int> $answerIds
     */
    public function setCorrectAnswerIdsForQuestion(int $questionId, array $answerIds): void
    {
        $this->assertAnswersBelongToQuestion($questionId, $answerIds);
        $this->answers->clearCorrectFlagsForQuestion($questionId);
        foreach ($answerIds as $answerId) {
            $this->answers->setIsCorrect((int) $answerId, true);
        }
    }

    public function delete(int $answerId): bool
    {
        return $this->answers->delete($answerId);
    }

    /**
     * @param list<int> $answerIds
     */
    private function assertAnswersBelongToQuestion(int $questionId, array $answerIds): void
    {
        foreach ($answerIds as $answerId) {
            $ownerQuestion = $this->answers->questionIdForAnswer((int) $answerId);
            if ($ownerQuestion !== $questionId) {
                throw new \InvalidArgumentException(
                    "Answer {$answerId} does not belong to question {$questionId}."
                );
            }
        }
    }

}
