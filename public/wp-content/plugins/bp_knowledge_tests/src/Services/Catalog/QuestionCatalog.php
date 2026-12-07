<?php

declare(strict_types=1);

namespace BpKnowledgeTests\Services\Catalog;

use BpKnowledgeTests\Domain\Record\QuestionRecord;
use BpKnowledgeTests\Infrastructure\Repository\QuestionRepository;

final class QuestionCatalog
{
    public function __construct(private QuestionRepository $questions)
    {
    }

    public function find(int $id): ?QuestionRecord
    {
        return $this->questions->findById($id);
    }

    /**
     * @return list<QuestionRecord>
     */
    public function listForTest(int $testId): array
    {
        return $this->questions->listByTestId($testId);
    }

    public function create(
        int $testId,
        string $question,
        string $explanation,
        string $reference,
    ): int {
        return $this->questions->create($testId, $question, $explanation, $reference);
    }

    public function update(
        int $questionId,
        string $question,
        string $explanation,
        string $reference,
    ): bool {
        return $this->questions->update($questionId, $question, $explanation, $reference);
    }

    public function delete(int $questionId): bool
    {
        return $this->questions->delete($questionId);
    }
}
